import { after } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { db, type Client } from "@/lib/supabase";
import { allSettings } from "@/lib/seo/store";
import { customerMessage, freshReply, leadFlowConfig, parseFrom } from "@/lib/lead-flow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Enquiry emails for the lead flow. A client's enquiries mailbox auto-forwards to their lead inbox address
 * (seo_settings.config.leadFlow.inbox, e.g. surfacemagic@in.ascdev.tech), which is received by Resend.
 *
 * Resend webhook (event email.received) pointed at /api/inbound/email?k=<LEAD_INBOUND_SECRET>. The webhook
 * carries metadata only, so the body is fetched from Resend's Receiving API.
 * Any other forwarder can POST { to, from, subject, text, attachments: number } with the same ?k=.
 */
const secretOk = (given: string | null) => {
  const want = process.env.LEAD_INBOUND_SECRET?.trim();
  if (!want || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
};

type Mail = { id: string; to: string[]; from: string; subject: string; text: string; attachments: number; images: number };

const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : typeof v === "string" ? [v] : []);
const addr = (s: string) => (/<([^>]+)>/.exec(s)?.[1] ?? s).trim().toLowerCase();

async function readMail(raw: Record<string, unknown>): Promise<Mail | null> {
  // Resend: { type: "email.received", data: { email_id, from, to, subject, attachments: [...] } }
  if (raw.type === "email.received" && raw.data && typeof raw.data === "object") {
    const d = raw.data as Record<string, unknown>;
    const id = String(d.email_id ?? d.id ?? "");
    if (!id) return null;
    const atts = Array.isArray(d.attachments) ? (d.attachments as { content_type?: string }[]) : [];
    let text = "";
    let from = String(d.from ?? "");
    const key = process.env.RESEND_API_KEY;
    if (key) {
      const res = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(20_000) });
      if (res.ok) {
        const full = (await res.json().catch(() => ({}))) as { text?: string; html?: string; headers?: Record<string, string> };
        text = full.text || (full.html ?? "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
        if (full.headers?.from) from = full.headers.from; // keeps the sender's display name
      } else console.error("Resend receiving fetch failed", res.status);
    }
    return { id: `resend:${id}`, to: list(d.to), from, subject: String(d.subject ?? ""), text, attachments: atts.length, images: atts.filter((a) => /^image\//.test(a.content_type ?? "")).length };
  }
  // Generic forwarder.
  if (raw.from && raw.to) {
    const n = Number(raw.attachments ?? 0) || 0;
    return { id: `mail:${String(raw.message_id ?? raw.id ?? `${raw.from}|${raw.subject}|${String(raw.text ?? "").slice(0, 80)}`)}`, to: list(raw.to), from: String(raw.from), subject: String(raw.subject ?? ""), text: String(raw.text ?? ""), attachments: n, images: Number(raw.images ?? n) || 0 };
  }
  return null;
}

export async function POST(request: Request) {
  if (!secretOk(new URL(request.url).searchParams.get("k"))) return new Response("Forbidden", { status: 403 });
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(await request.text());
  } catch {
    return Response.json({ ok: false, error: "Bad request" }, { status: 400 });
  }
  const mail = await readMail(raw);
  if (!mail) return Response.json({ ok: true, skipped: "not an email" });

  // Which client: the lead inbox address the email was sent (or forwarded) to.
  const to = new Set(mail.to.map(addr));
  const settings = (await allSettings()).find((s) => {
    const cfg = leadFlowConfig(s.config);
    return cfg.enabled && cfg.inbox && to.has(cfg.inbox);
  });
  if (!settings) return Response.json({ ok: true, skipped: "no client for this address" });
  const { data: client } = await db().from("clients").select("*").eq("id", settings.client_id).maybeSingle<Client>();
  if (!client) return Response.json({ ok: true, skipped: "client missing" });

  const sender = parseFrom(mail.from);
  if (!sender.email || /no-?reply|mailer-daemon|postmaster/i.test(sender.email)) return Response.json({ ok: true, skipped: "automated sender" });
  const body = freshReply(mail.text);
  const text = [mail.subject && !/^re:/i.test(mail.subject) ? `Subject: ${mail.subject}` : "", body].filter(Boolean).join("\n");

  // Answer Resend quickly; the check and the reply happen after.
  after(() => customerMessage({ client, channel: "email", sourceRef: mail.id, email: sender.email, name: sender.name, text, photoCount: mail.images, createIfNew: true }));
  return Response.json({ ok: true });
}

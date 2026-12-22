import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { db } from "./supabase";
import { ASSETS_BUCKET, env } from "./env";
import { notifyAdmin, sendEmail, signoff } from "./email";
import { cannotSign, currentSigner, EVENT_LABEL, shortRef, ukTime, type ContractStatus, type SignerStatus } from "./esign-pure";

export type Contract = {
  id: string;
  title: string;
  client_id: string | null;
  message: string | null;
  original_path: string;
  original_sha256: string;
  original_pages: number;
  signed_path: string | null;
  signed_sha256: string | null;
  status: ContractStatus;
  created_at: string;
  sent_at: string | null;
  completed_at: string | null;
};
export type Signer = {
  id: string;
  contract_id: string;
  position: number;
  name: string;
  email: string;
  token: string;
  status: SignerStatus;
  sent_at: string | null;
  viewed_at: string | null;
  signed_at: string | null;
  typed_name: string | null;
  signature_path: string | null;
  ip: string | null;
  user_agent: string | null;
  decline_reason: string | null;
};
export type ContractEvent = { id: number; contract_id: string; signer_id: string | null; kind: string; detail: string | null; ip: string | null; at: string };

const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const signLink = (s: Signer) => `${env.appUrl}/sign/${s.token}`;
const first = (name: string) => name.trim().split(/\s+/)[0];
const fileName = (c: Contract, signed: boolean) => `${c.title.replace(/[^\w]+/g, "-").replace(/^-|-$/g, "")}${signed ? "-signed" : ""}.pdf`;

async function event(contractId: string, kind: string, detail?: string | null, signerId?: string | null, ip?: string | null) {
  await db().from("contract_events").insert({ contract_id: contractId, kind, detail: detail ?? null, signer_id: signerId ?? null, ip: ip ?? null });
}

async function download(path: string): Promise<Uint8Array> {
  const { data, error } = await db().storage.from(ASSETS_BUCKET).download(path);
  if (error || !data) throw new Error(`Couldn't load ${path}: ${error?.message}`);
  return new Uint8Array(await data.arrayBuffer());
}

async function upload(path: string, bytes: Uint8Array, contentType: string) {
  const { error } = await db().storage.from(ASSETS_BUCKET).upload(path, bytes, { contentType, upsert: true });
  if (error) throw new Error(`Couldn't save ${path}: ${error.message}`);
}

/* ---------- reading ---------- */

export async function listContracts() {
  const [{ data: cs }, { data: ss }] = await Promise.all([
    db().from("contracts").select("*").order("created_at", { ascending: false }).limit(200),
    db().from("contract_signers").select("*").order("position"),
  ]);
  return ((cs ?? []) as Contract[]).map((c) => ({ ...c, signers: ((ss ?? []) as Signer[]).filter((s) => s.contract_id === c.id) }));
}

export async function getContract(id: string) {
  const { data: c } = await db().from("contracts").select("*").eq("id", id).maybeSingle();
  if (!c) return null;
  const [{ data: ss }, { data: ev }] = await Promise.all([
    db().from("contract_signers").select("*").eq("contract_id", id).order("position"),
    db().from("contract_events").select("*").eq("contract_id", id).order("at"),
  ]);
  return { contract: c as Contract, signers: (ss ?? []) as Signer[], events: (ev ?? []) as ContractEvent[] };
}

export async function bySignerToken(token: string) {
  if (!/^[a-f0-9]{40}$/.test(token)) return null;
  const { data: s } = await db().from("contract_signers").select("*").eq("token", token).maybeSingle();
  if (!s) return null;
  const all = await getContract((s as Signer).contract_id);
  return all ? { ...all, signer: s as Signer } : null;
}

/** The PDF to show: the signed copy once everyone has signed, otherwise the original. */
export async function contractPdf(c: Contract, which: "auto" | "original" | "signed" = "auto") {
  const signed = which === "signed" || (which === "auto" && !!c.signed_path);
  const path = signed && c.signed_path ? c.signed_path : c.original_path;
  return { bytes: await download(path), name: fileName(c, path === c.signed_path) };
}

/* ---------- creating and sending ---------- */

export async function createContract(p: { title: string; clientId: string | null; message: string | null; pdf: Uint8Array; signers: { name: string; email: string }[] }) {
  const doc = await PDFDocument.load(p.pdf).catch(() => null);
  if (!doc) throw new Error("That file isn't a readable PDF.");
  const id = crypto.randomUUID();
  const original_path = `contracts/${id}/original.pdf`;
  await upload(original_path, p.pdf, "application/pdf");
  const { error } = await db().from("contracts").insert({
    id, title: p.title.trim(), client_id: p.clientId, message: p.message?.trim() || null,
    original_path, original_sha256: sha256(p.pdf), original_pages: doc.getPageCount(),
  });
  if (error) throw new Error(error.message);
  const rows = p.signers.map((s, i) => ({ contract_id: id, position: i, name: s.name.trim(), email: s.email.trim().toLowerCase(), token: randomBytes(20).toString("hex") }));
  const { error: e2 } = await db().from("contract_signers").insert(rows);
  if (e2) throw new Error(e2.message);
  await event(id, "created", `${p.title.trim()}, ${doc.getPageCount()} page${doc.getPageCount() === 1 ? "" : "s"}, ${rows.length} signer${rows.length === 1 ? "" : "s"}`);
  return id;
}

async function emailSigner(c: Contract, s: Signer, kind: "request" | "reminder") {
  const text = `Hi ${first(s.name)},

${kind === "reminder" ? "A quick reminder: " : ""}Ayush Chavan at ASC Development has sent you "${c.title}" to sign.${c.message ? `\n\n${c.message}` : ""}

Read and sign it here:
${signLink(s)}

It takes about a minute, on your phone or computer. You'll get a signed copy by email once everyone has signed.

${signoff()}`;
  await sendEmail({ to: s.email, subject: `${kind === "reminder" ? "Reminder: " : ""}Please sign: ${c.title}`, text });
}

export async function sendContract(id: string) {
  const all = await getContract(id);
  if (!all) throw new Error("Contract not found.");
  const { contract: c, signers } = all;
  if (c.status !== "draft") throw new Error("This contract has already been sent.");
  const next = currentSigner(signers);
  if (!next) throw new Error("This contract has no signers.");
  await db().from("contracts").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", id);
  await event(id, "sent");
  await sendTo({ ...c, status: "sent" }, next);
}

async function sendTo(c: Contract, s: Signer) {
  await emailSigner(c, s, "request");
  await db().from("contract_signers").update({ status: s.status === "viewed" ? "viewed" : "sent", sent_at: new Date().toISOString() }).eq("id", s.id);
  await event(c.id, "emailed", `${s.name} <${s.email}>`, s.id);
}

export async function remindContract(id: string) {
  const all = await getContract(id);
  if (!all || all.contract.status !== "sent") throw new Error("Only contracts waiting for a signature can be reminded.");
  const s = currentSigner(all.signers);
  if (!s) return;
  await emailSigner(all.contract, s, "reminder");
  await event(id, "reminded", `${s.name} <${s.email}>`, s.id);
}

export async function voidContract(id: string) {
  await db().from("contracts").update({ status: "void" }).eq("id", id).in("status", ["draft", "sent"]);
  await event(id, "voided");
}

/* ---------- signing ---------- */

export async function markViewed(token: string, ip: string | null) {
  const found = await bySignerToken(token);
  if (!found || found.signer.viewed_at || found.contract.status !== "sent") return;
  await db().from("contract_signers").update({ viewed_at: new Date().toISOString(), status: found.signer.status === "signed" ? "signed" : "viewed" }).eq("id", found.signer.id);
  await event(found.contract.id, "viewed", found.signer.name, found.signer.id, ip);
}

export async function signContract(token: string, p: { typedName: string; signaturePng: string | null; ip: string | null; userAgent: string | null }) {
  const found = await bySignerToken(token);
  if (!found) throw new Error("This signing link isn't valid.");
  const { contract: c, signers, signer: s } = found;
  const why = cannotSign(c, signers, s.id);
  if (why) throw new Error(why);
  const typed = p.typedName.trim();
  if (typed.length < 2) throw new Error("Type your full name to sign.");

  let signature_path: string | null = null;
  const m = p.signaturePng?.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
  if (m && m[1].length < 1_500_000) {
    signature_path = `contracts/${c.id}/signature-${s.position}.png`;
    await upload(signature_path, Buffer.from(m[1], "base64"), "image/png");
  }
  const now = new Date().toISOString();
  const { data: updated } = await db()
    .from("contract_signers")
    .update({ status: "signed", signed_at: now, typed_name: typed, signature_path, ip: p.ip, user_agent: p.userAgent?.slice(0, 300) ?? null })
    .eq("id", s.id)
    .neq("status", "signed")
    .select("id");
  if (!updated?.length) throw new Error("You've already signed this document.");
  await event(c.id, "signed", `${typed} (${s.email})`, s.id, p.ip);

  const after = signers.map((x) => (x.id === s.id ? { ...x, status: "signed" as const } : x));
  const next = currentSigner(after);
  if (next) await sendTo(c, next);
  else await finalise(c.id);
}

export async function declineContract(token: string, reason: string, ip: string | null) {
  const found = await bySignerToken(token);
  if (!found) throw new Error("This signing link isn't valid.");
  const why = cannotSign(found.contract, found.signers, found.signer.id);
  if (why) throw new Error(why);
  await db().from("contract_signers").update({ status: "declined", decline_reason: reason.trim().slice(0, 500) || null }).eq("id", found.signer.id);
  await db().from("contracts").update({ status: "declined" }).eq("id", found.contract.id);
  await event(found.contract.id, "declined", `${found.signer.name}${reason.trim() ? `: ${reason.trim()}` : ""}`, found.signer.id, ip);
  await notifyAdmin(`Declined: ${found.contract.title}`, [`${found.signer.name} declined to sign.`, reason.trim() ? `Reason: ${reason.trim()}` : "No reason given."]).catch(() => {});
}

/* ---------- the signed copy ---------- */

async function finalise(id: string) {
  const all = await getContract(id);
  if (!all) return;
  const { contract: c, signers } = all;
  const original = await download(c.original_path);
  const sigs = await Promise.all(signers.map(async (s) => (s.signature_path ? download(s.signature_path).catch(() => null) : null)));
  const completedAt = new Date().toISOString();
  const bytes = await buildSignedPdf(c, signers, sigs, all.events, original, completedAt);
  const signed_path = `contracts/${id}/signed.pdf`;
  await upload(signed_path, bytes, "application/pdf");
  await db().from("contracts").update({ status: "completed", completed_at: completedAt, signed_path, signed_sha256: sha256(bytes) }).eq("id", id);
  await event(id, "completed");

  const attachment = { filename: fileName(c, true), content: Buffer.from(bytes) };
  for (const s of signers) {
    await sendEmail({
      to: s.email,
      subject: `Signed: ${c.title}`,
      text: `Hi ${first(s.name)},\n\nEveryone has signed "${c.title}". Your signed copy is attached, with a signature certificate on the last page.\n\n${signoff()}`,
      attachments: [attachment],
    }).catch(() => {});
  }
  await notifyAdmin(`Fully signed: ${c.title}`, signers.map((s) => `${s.name} signed ${s.signed_at ? ukTime(s.signed_at) : ""}`)).catch(() => {});
}

export async function buildSignedPdf(c: Contract, signers: Signer[], sigs: (Uint8Array | null)[], events: ContractEvent[], original: Uint8Array, completedAt: string) {
  const pdf = await PDFDocument.load(original);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const script = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const grey = rgb(0.42, 0.45, 0.5);
  const ink = rgb(0.07, 0.09, 0.15);
  const ref = shortRef(c.id);

  for (const page of pdf.getPages()) {
    const t = `Ref ${ref} · Signed electronically via ASC Development · see signature certificate`;
    page.drawText(t, { x: 36, y: 14, size: 7, font, color: grey });
  }

  const W = 595.28, H = 841.89, M = 48;
  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - M;
  const ensure = (h: number) => {
    if (y - h < M) {
      page = pdf.addPage([W, H]);
      y = H - M;
    }
  };
  const text = (s: string, size = 10, f: PDFFont = font, color = ink, x = M) => {
    const words = s.split(/\s+/);
    let line = "";
    const lines: string[] = [];
    for (const w of words) {
      const tryLine = line ? `${line} ${w}` : w;
      if (f.widthOfTextAtSize(tryLine, size) > W - x - M) {
        lines.push(line);
        line = w;
      } else line = tryLine;
    }
    if (line) lines.push(line);
    for (const l of lines) {
      ensure(size + 4);
      page.drawText(l, { x, y: y - size, size, font: f, color });
      y -= size + 4;
    }
  };

  text("Signature certificate", 20, bold);
  y -= 6;
  text(c.title, 12, bold);
  text(`Reference ${ref} · ${c.original_pages} page${c.original_pages === 1 ? "" : "s"} · completed ${ukTime(completedAt)} (UK time)`, 9, font, grey);
  text(`Original document SHA-256: ${c.original_sha256}`, 8, font, grey);
  y -= 14;

  for (let i = 0; i < signers.length; i++) {
    const s = signers[i];
    ensure(120);
    page.drawRectangle({ x: M, y: y - 104, width: W - 2 * M, height: 104, borderColor: rgb(0.89, 0.9, 0.92), borderWidth: 1 });
    const top = y;
    y -= 12;
    text(s.name, 12, bold, ink, M + 14);
    text(s.email, 9, font, grey, M + 14);
    text(`Signed ${s.signed_at ? ukTime(s.signed_at) : ""} · IP ${s.ip ?? "unknown"}`, 9, font, grey, M + 14);
    text(`Typed name: ${s.typed_name ?? ""}`, 9, font, grey, M + 14);
    const sig = sigs[i];
    const boxX = W - M - 200;
    if (sig) {
      const img = await pdf.embedPng(sig);
      const scale = Math.min(180 / img.width, 70 / img.height);
      page.drawImage(img, { x: boxX + 10, y: top - 90, width: img.width * scale, height: img.height * scale });
    } else if (s.typed_name) {
      page.drawText(s.typed_name, { x: boxX + 10, y: top - 60, size: 24, font: script, color: rgb(0.12, 0.23, 0.54) });
    }
    y = top - 118;
  }

  y -= 6;
  text("Audit trail", 13, bold);
  y -= 4;
  for (const e of events.concat([{ id: -1, contract_id: c.id, signer_id: null, kind: "completed", detail: null, ip: null, at: completedAt }])) {
    text(`${ukTime(e.at)}  ·  ${EVENT_LABEL[e.kind] ?? e.kind}${e.detail ? `: ${e.detail}` : ""}${e.ip ? `  ·  IP ${e.ip}` : ""}`, 8.5, font, ink);
  }
  y -= 10;
  text("Each signer agreed to sign electronically, typed their name and signed in their browser after opening a private link sent to their email address. Under the Electronic Communications Act 2000, an electronic signature can be used as evidence in the same way as a handwritten one.", 8, font, grey);

  return pdf.save();
}

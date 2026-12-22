import { db, type Client } from "@/lib/supabase";
import { clientLabel } from "@/lib/clients";
import { campaignWhatsApp, listWhatsAppCampaigns, pastCustomers } from "@/lib/campaign-whatsapp";
import { dailyCostGbp, estimateCostGbp } from "@/lib/campaign-whatsapp-pure";
import { btn, btnQuiet, fmt, input } from "../ui";
import { approveAction, cancelAction, draftAction } from "./actions";

export const dynamic = "force-dynamic";

const OK: Record<string, string> = {
  drafted: "Saved. It's waiting for your approval below; nothing has been sent.",
  cancelled: "Cancelled. Anything not yet sent won't go out.",
};

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string; n?: string; client?: string }> }) {
  const sp = await searchParams;
  const [{ data }, campaigns] = await Promise.all([db().from("clients").select("*").order("business_name").returns<Client[]>(), listWhatsAppCampaigns()]);
  const clients = data ?? [];
  const chosen = clients.find((c) => c.id === sp.client);
  const preview = chosen ? await pastCustomers(chosen) : null;
  const sender = chosen ? await campaignWhatsApp(chosen.id) : null;

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">WhatsApp campaigns</h1>
        <p className="text-sm text-neutral-600">
          A WhatsApp message to the people a client has done a job for, either as a daily drip (say 20 a day, carrying on automatically and picking up new customers as jobs finish) or to everyone at once. You draft it, check the numbers, then approve it. Messages go out Monday to Saturday, 9am to 7pm. Anyone who replies STOP is taken off.
        </p>
      </div>
      {sp.ok === "approved" && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">Approved. {sp.n} messages are queued and will go out through the sending hours.</p>}
      {sp.ok && OK[sp.ok] && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{OK[sp.ok]}</p>}
      {sp.err && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{sp.err}</p>}

      <section className="space-y-3">
        <h2 className="font-medium">Campaigns</h2>
        {campaigns.length === 0 && <p className="text-sm text-neutral-500">None yet.</p>}
        {campaigns.map((c) => (
          <div key={c.id} className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="font-medium">{c.name}</div>
                <div className="text-xs text-neutral-500">
                  {c.business} · drafted {fmt(c.created_at)} {c.approved_at ? `· approved ${fmt(c.approved_at)}` : ""}
                </div>
              </div>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${c.status === "awaiting_approval" ? "bg-amber-100 text-amber-800" : c.status === "queued" ? "bg-green-100 text-green-800" : "bg-neutral-200 text-neutral-600"}`}>
                {c.status === "awaiting_approval" ? "Waiting for approval" : c.status === "queued" ? "Approved" : "Cancelled"}
              </span>
            </div>
            <p className="whitespace-pre-wrap rounded-lg bg-[#e7fbe7] p-3 text-sm">{c.body}</p>
            <div className="text-sm text-neutral-700">
              {c.per_day
                ? `Daily drip: ${c.per_day} a day, Monday to Saturday, about £${dailyCostGbp(c.per_day)} a day · ${c.recipients} past customers when last counted · keeps going and picks up new past customers until stopped`
                : `${c.recipients} people · about £${estimateCostGbp(c.recipients)} in WhatsApp fees · ${c.per_hour} an hour`}
              {c.status !== "awaiting_approval" && ` · sent ${c.sent}, waiting today ${c.queued}, failed ${c.failed}`}
            </div>
            {c.status === "awaiting_approval" && (
              <form action={approveAction} className="flex flex-wrap items-end gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
                <input type="hidden" name="id" value={c.id} />
                <label className="space-y-1">
                  <span className="block text-xs text-neutral-600">Start (UK time; empty = next sending hour)</span>
                  <input type="datetime-local" name="start" className={input} />
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="confirm" required /> These are customers the client may message on WhatsApp, and the template is approved by Meta
                </label>
                <button className={btn}>Approve and queue</button>
              </form>
            )}
            {(c.status === "awaiting_approval" || (c.status === "queued" && (c.queued > 0 || c.per_day))) && (
              <form action={cancelAction}>
                <input type="hidden" name="id" value={c.id} />
                <button className={`${btnQuiet} text-red-700`}>{c.status === "queued" ? (c.per_day ? "Stop the drip" : "Stop the rest") : "Cancel"}</button>
              </form>
            )}
          </div>
        ))}
      </section>

      <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
        <h2 className="font-medium">Draft a new one</h2>
        <form className="flex flex-wrap items-end gap-2">
          <select name="client" defaultValue={chosen?.id ?? ""} className={input}>
            <option value="">Choose a client</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {clientLabel(c)}
              </option>
            ))}
          </select>
          <button className={btnQuiet}>Check audience</button>
        </form>
        {chosen && preview && (
          <>
            <p className="text-sm text-neutral-700">
              {clientLabel(chosen)}: <b>{preview.recipients.length}</b> past customers with a mobile number ({preview.skippedNoMobile} without one, opted-out people already left out). About 5p a message in WhatsApp fees: £{dailyCostGbp(20)} a day at 20 a day, or £{estimateCostGbp(preview.recipients.length)} to reach all of them.
            </p>
            {!sender && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">No WhatsApp sender and approved template are set up for this client yet (seo_settings config, campaignWhatsApp). You can draft now, but it can&apos;t be approved until that&apos;s in place.</p>}
            <form action={draftAction} className="space-y-3">
              <input type="hidden" name="clientId" value={chosen.id} />
              <input name="name" required placeholder="Campaign name, e.g. January past customers" className={`${input} w-full`} />
              <textarea name="preview" required rows={6} className={`${input} w-full`} placeholder="Paste the approved template text exactly as Meta approved it, with {{1}} where the first name goes." />
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <label className="flex items-center gap-2">
                  <input type="radio" name="mode" value="drip" defaultChecked /> Daily drip:
                  <input name="perDay" type="number" min={1} max={250} defaultValue={20} className={`${input} w-20`} /> a day, ongoing
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name="mode" value="all" /> Everyone now, at
                  <input name="perHour" type="number" min={20} max={500} defaultValue={100} className={`${input} w-20`} /> an hour
                </label>
                <input name="tag" placeholder="Only this tag (optional)" className={input} />
              </div>
              <button className={btn}>Save for approval</button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

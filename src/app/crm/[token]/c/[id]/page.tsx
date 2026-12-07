import Link from "next/link";
import { notFound } from "next/navigation";
import { clientLabel } from "@/lib/clients";
import { STAGES } from "@/lib/crm";
import { customerTimeline, firstSources } from "@/lib/crm-desk";
import { displayPhone } from "@/lib/phone";
import { WHEN_PRESETS } from "@/lib/tasks";
import { db } from "@/lib/supabase";
import { contactEnquiries } from "@/lib/enquiry-view";
import { EnquiryCard } from "../../../../m/[token]/enquiry-card";
import { loadClient, loadContact } from "../../../../m/[token]/data";
import { moveStage, newTask, saveDetails, tickTask, writeNote } from "../../actions";
import { Avatar, Card, Flash, Icon, Shell, SourceBadge, StageBadge, WhatsAppIcon, btn, btnQuiet, btnWa, input, isRealPhone, money, waLink, when, e164 } from "../../ui";

export const dynamic = "force-dynamic";

const TONE: Record<string, string> = { in: "bg-sky-500", out: "bg-neutral-400", note: "bg-amber-400", money: "bg-emerald-500", review: "bg-yellow-400", system: "bg-violet-400" };

/** One customer: details, stage, every interaction in order, notes and tasks. */
export default async function Customer({ params, searchParams }: { params: Promise<{ token: string; id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { token, id } = await params;
  const c = await loadClient(token);
  if (!c) notFound();
  const contact = await loadContact(c.id, id);
  if (!contact) notFound();
  const sp = await searchParams;
  const tz = c.timezone || "Europe/London";
  const [timeline, sources, tasks, enquiries] = await Promise.all([
    customerTimeline(c, contact),
    firstSources(c, [contact.id]),
    db().from("contact_tasks").select("id, title, due_at").eq("client_id", c.id).eq("contact_id", contact.id).is("done_at", null).order("due_at").returns<{ id: string; title: string; due_at: string }[]>(),
    contactEnquiries(c.id, contact),
  ]);
  const page = `/crm/${token}/c/${contact.id}`;
  const src = sources.get(contact.id) ?? "other";
  const wa = waLink(contact.phone, `Hi ${(contact.name ?? "").split(" ")[0] || "there"}, it's ${clientLabel(c)}. `);
  const hidden = (<><input type="hidden" name="token" value={token} /><input type="hidden" name="contactId" value={contact.id} /></>);

  return (
    <Shell token={token} clientId={c.id} business={clientLabel(c)} active="customers" title={contact.name || displayPhone(contact.phone)} subtitle={contact.stage_changed_at ? `Stage last changed ${when(contact.stage_changed_at, tz)}` : undefined} actions={<Link className={btnQuiet} href={`/crm/${token}`}>Back to leads</Link>}>
      <Flash ok={sp.ok} err={sp.err} />
      <section className="mb-5 overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <div className="flex flex-wrap items-center gap-4 bg-gradient-to-r from-sky-50 via-white to-white p-5">
          <Avatar name={contact.name} seed={contact.id} size="h-14 w-14 text-lg" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl font-semibold tracking-tight">{contact.name || displayPhone(contact.phone)}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-neutral-500">
              <span>{displayPhone(contact.phone)}</span>{contact.email && <><span>·</span><a className="hover:underline" href={`mailto:${contact.email}`}>{contact.email}</a></>}
              <StageBadge stage={contact.stage} /><SourceBadge source={src} />
              {contact.job_value_pence != null && <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-xs font-semibold text-emerald-700">{money(contact.job_value_pence)}</span>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {isRealPhone(contact.phone) && <a className={btnQuiet} href={`tel:${e164(contact.phone)}`}><Icon name="phone" />Call</a>}
            <Link className={btn} href={`/m/${token}/c/${contact.id}`}><Icon name="text" />Message</Link>
            {wa && <a className={btnWa} href={wa} target="_blank" rel="noopener"><WhatsAppIcon />WhatsApp</a>}
            {contact.email && <a className={btnQuiet} href={`mailto:${contact.email}`}><Icon name="mail" />Email</a>}
          </div>
        </div>
        <form action={moveStage} className="grid grid-cols-3 border-t border-neutral-100 sm:grid-cols-6">
          {hidden}
          {STAGES.map((st, i) => {
            const idx = STAGES.findIndex((x) => x.key === contact.stage);
            const reached = contact.stage !== "lost" && idx >= i && st.key !== "lost";
            const current = contact.stage === st.key;
            return (
              <button key={st.key} name="stage" value={st.key} className={`relative px-2 py-3 text-xs font-semibold transition sm:text-sm ${current ? (st.key === "lost" ? "bg-neutral-200 text-neutral-700" : "bg-neutral-900 text-white") : reached ? "bg-sky-50 text-sky-800 hover:bg-sky-100" : "text-neutral-500 hover:bg-neutral-50"} ${i ? "border-l border-neutral-100" : ""}`}>
                {reached && !current && <span aria-hidden>✓ </span>}{st.label}
              </button>
            );
          })}
        </form>
      </section>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          {!!enquiries.length && (
            <Card title={enquiries.length > 1 ? `Quote requests (${enquiries.length})` : "Quote request"}>
              <div className="space-y-3">{enquiries.map((e) => <EnquiryCard key={e.id} e={e} when={when(e.created_at, tz)} />)}</div>
            </Card>
          )}
          <Card title="Timeline">
            <ol className="space-y-4">
              {timeline.map((t, i) => (
                <li key={i} className="flex gap-3">
                  <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${TONE[t.tone]}`} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm"><span className="font-medium">{t.href ? <Link href={t.href} className="hover:underline">{t.title}</Link> : t.title}</span> <span className="text-xs text-neutral-500">· {t.kind} · {when(t.at, tz)}</span></p>
                    {t.body && <p className="mt-0.5 whitespace-pre-wrap text-sm text-neutral-600">{t.body}</p>}
                  </div>
                </li>
              ))}
              {!timeline.length && <li className="text-sm text-neutral-500">Nothing yet.</li>}
            </ol>
          </Card>
          <Card title="Add a note">
            <form action={writeNote} className="space-y-2">
              {hidden}
              <textarea name="body" rows={3} className={input} placeholder="Only you see this. e.g. Wants it done before Christmas, side gate code 1234" />
              <button className={btn}>Save note</button>
            </form>
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Details">
            <form action={saveDetails} className="space-y-2 text-sm">
              {hidden}
              <label className="block">Name<input name="name" defaultValue={contact.name ?? ""} className={input} /></label>
              <p className="text-neutral-600">Phone: <a className="font-medium" href={`tel:${contact.phone}`}>{displayPhone(contact.phone)}</a></p>
              <label className="block">Email<input name="email" type="email" defaultValue={contact.email ?? ""} className={input} /></label>
              <label className="block">Address<input name="address" defaultValue={contact.address ?? ""} className={input} /></label>
              <label className="block">Job value (£)<input name="job_value" inputMode="decimal" defaultValue={contact.job_value_pence != null ? String(contact.job_value_pence / 100) : ""} className={input} /></label>
              <label className="block">Tags, comma separated<input name="tags" defaultValue={(contact.tags ?? []).join(", ")} className={input} placeholder="roof, landlord" /></label>
              <button className={btn}>Save</button>
            </form>
          </Card>
          <Card title="Follow-ups">
            <ul className="mb-3 space-y-2">
              {(tasks.data ?? []).map((t) => (
                <li key={t.id} className="flex items-start gap-2 text-sm">
                  <form action={tickTask}><input type="hidden" name="token" value={token} /><input type="hidden" name="taskId" value={t.id} /><input type="hidden" name="back" value={page} /><button className="mt-0.5 h-4 w-4 rounded border border-neutral-400 hover:bg-neutral-100" aria-label="Mark done" /></form>
                  <span><span className="font-medium">{t.title}</span><span className="block text-xs text-neutral-500">Due {when(t.due_at, tz)}</span></span>
                </li>
              ))}
              {!tasks.data?.length && <li className="text-sm text-neutral-500">No follow-ups.</li>}
            </ul>
            <form action={newTask} className="space-y-2">
              {hidden}
              <input type="hidden" name="back" value={page} />
              <input name="title" className={input} placeholder="e.g. Chase the quote" />
              <select name="when" className={input} defaultValue="tomorrow">{WHEN_PRESETS.map((w) => <option key={w.key} value={w.key}>{w.label}</option>)}</select>
              <button className={btnQuiet}>Add follow-up</button>
            </form>
          </Card>
          <div className="flex flex-wrap gap-2 text-sm">
            <Link className={btnQuiet} href={`/m/${token}/docs/new?contact=${contact.id}`}>New quote</Link>
            <Link className={btnQuiet} href={`/m/${token}/calendar`}>Book them in</Link>
          </div>
        </div>
      </div>
    </Shell>
  );
}

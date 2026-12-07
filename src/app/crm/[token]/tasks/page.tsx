import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/supabase";
import { clientLabel } from "@/lib/clients";
import { WHEN_PRESETS } from "@/lib/tasks";
import { loadClient } from "../../../m/[token]/data";
import { newTask, tickTask } from "../actions";
import { Card, Shell, btn, input, when } from "../ui";

export const dynamic = "force-dynamic";

type T = { id: string; title: string; due_at: string; done_at: string | null; contact_id: string | null; contacts: { name: string | null; phone: string } | null };

export default async function Tasks({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ ok?: string; err?: string; done?: string }> }) {
  const { token } = await params;
  const c = await loadClient(token);
  if (!c) notFound();
  const sp = await searchParams;
  const tz = c.timezone || "Europe/London";
  const showDone = sp.done === "1";
  let q = db().from("contact_tasks").select("id, title, due_at, done_at, contact_id, contacts(name, phone)").eq("client_id", c.id);
  q = showDone ? q.not("done_at", "is", null).order("done_at", { ascending: false }) : q.is("done_at", null).order("due_at");
  const { data } = await q.limit(300).returns<T[]>();
  const now = new Date().toISOString();
  const rows = data ?? [];
  const page = `/crm/${token}/tasks`;
  const group = (label: string, items: T[]) =>
    items.length ? (
      <Card title={`${label} (${items.length})`}>
        <ul className="divide-y divide-neutral-100">
          {items.map((t) => (
            <li key={t.id} className="flex items-start gap-3 py-2.5 text-sm">
              {!t.done_at && <form action={tickTask}><input type="hidden" name="token" value={token} /><input type="hidden" name="taskId" value={t.id} /><input type="hidden" name="back" value={page} /><button className="mt-0.5 h-4 w-4 rounded border border-neutral-400 hover:bg-neutral-100" aria-label="Mark done" /></form>}
              <div className="min-w-0 flex-1"><p className="font-medium">{t.title}</p><p className="text-xs text-neutral-500">{t.done_at ? `Done ${when(t.done_at, tz)}` : `Due ${when(t.due_at, tz)}`}{t.contact_id && t.contacts ? <> · <Link className="hover:underline" href={`/crm/${token}/c/${t.contact_id}`}>{t.contacts.name || t.contacts.phone}</Link></> : null}</p></div>
            </li>
          ))}
        </ul>
      </Card>
    ) : null;

  return (
    <Shell token={token} clientId={c.id} business={clientLabel(c)} active="tasks" title="Tasks" actions={<Link className="text-sm text-neutral-600 hover:underline" href={showDone ? page : `${page}?done=1`}>{showDone ? "Show open tasks" : "Show finished tasks"}</Link>}>
      {(sp.ok || sp.err) && <p className={`mb-4 rounded-xl px-4 py-3 text-sm ${sp.err ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800"}`}>{sp.err ?? sp.ok}</p>}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          {showDone ? group("Finished", rows) : <>{group("Overdue", rows.filter((t) => t.due_at < now))}{group("Coming up", rows.filter((t) => t.due_at >= now))}</>}
          {!rows.length && <p className="text-sm text-neutral-500">{showDone ? "Nothing finished yet." : "Nothing to do. Add follow-ups here or on a customer."}</p>}
        </div>
        <Card title="New task">
          <form action={newTask} className="space-y-2">
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="back" value={page} />
            <input name="title" className={input} placeholder="e.g. Ring back about the roof quote" />
            <select name="when" className={input} defaultValue="tomorrow">{WHEN_PRESETS.map((w) => <option key={w.key} value={w.key}>{w.label}</option>)}</select>
            <button className={btn}>Add task</button>
          </form>
          <p className="mt-3 text-xs text-neutral-500">Reminders arrive on the owner&apos;s phone when a task is due.</p>
        </Card>
      </div>
    </Shell>
  );
}

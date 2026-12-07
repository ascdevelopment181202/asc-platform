import { notFound } from "next/navigation";
import { clientLabel } from "@/lib/clients";
import { mondayBoards, mondaySettings } from "@/lib/monday";
import { loadClient } from "../../../m/[token]/data";
import { Card, Flash, Shell, btn, btnQuiet, input, select, when } from "../ui";
import { chooseMondayBoard, connectMonday, disconnectMonday, testMonday } from "./actions";

export const dynamic = "force-dynamic";

/** Connections to the client's other tools. First: send every website lead to their Monday.com board. */
export default async function Settings({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { token } = await params;
  const c = await loadClient(token);
  if (!c) notFound();
  const sp = await searchParams;
  const tz = c.timezone || "Europe/London";
  const s = await mondaySettings(c.id);
  const boards = s?.token ? await mondayBoards(s.token).catch(() => null) : null;
  const hidden = <input type="hidden" name="token" value={token} />;

  return (
    <Shell token={token} clientId={c.id} business={clientLabel(c)} active="leads" title="Settings" subtitle="Connect your other tools">
      <Flash ok={sp.ok} err={sp.err} />
      <div className="max-w-2xl space-y-5">
        <Card title="Monday.com">
          {!s?.token ? (
            <>
              <p className="text-sm text-neutral-600">Send every website quote request straight to your Monday.com board as a new item, with the name, phone, email, postcode, service and message filled in. Leads still come into this CRM as well.</p>
              <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-sm text-neutral-700">
                <li>In Monday.com, click your profile picture (top right), then <b>Developers</b>.</li>
                <li>Open <b>My access tokens</b> (or <b>API token</b>), click <b>Show</b>, then <b>Copy</b>.</li>
                <li>Paste it below and press Connect. Only this CRM uses it, to add leads to your board.</li>
              </ol>
              <form action={connectMonday} className="mt-4 flex flex-col gap-2 sm:flex-row">
                {hidden}
                <input name="mondayToken" type="password" autoComplete="off" required placeholder="Paste your Monday.com API token" className={input} />
                <button className={btn}>Connect</button>
              </form>
            </>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-neutral-600">Connected as <b className="text-neutral-900">{s.account || "your Monday.com account"}</b>.</p>
              {boards === null && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">Couldn&apos;t load your boards. The token may have been removed in Monday.com. Disconnect and connect again.</p>}
              {boards && (
                <form action={chooseMondayBoard} className="space-y-2">
                  {hidden}
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500">Board and group for new leads</label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <select name="board" defaultValue={s.boardId ? `${s.boardId}|${s.groupId ?? ""}` : ""} className={`${select} w-full`} required>
                      <option value="" disabled>Choose a board</option>
                      {boards.map((b) => (
                        <optgroup key={b.id} label={b.name}>
                          <option value={`${b.id}|`}>{b.name} (top group)</option>
                          {b.groups.map((g) => <option key={g.id} value={`${b.id}|${g.id}`}>{b.name} → {g.title}</option>)}
                        </optgroup>
                      ))}
                    </select>
                    <button className={btn}>{s.boardId ? "Update" : "Save"}</button>
                  </div>
                  <p className="text-xs text-neutral-500">We fill the columns we can match by name (Phone, Email, Postcode, Service, Notes or Message, Lead source, Date). Everything else goes in the item&apos;s first update, so nothing is lost.</p>
                </form>
              )}
              {s.boardId && (
                <div className="rounded-xl bg-neutral-50 p-3 text-sm">
                  <p>Website leads go to <b>{s.boardName}</b>.</p>
                  {s.lastSentAt && <p className="text-neutral-500">Last lead sent {when(s.lastSentAt, tz)}.</p>}
                  {s.lastError && <p className="mt-1 text-red-700">Last attempt failed: {s.lastError}</p>}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {s.boardId && <form action={testMonday}>{hidden}<button className={btnQuiet}>Send a test lead</button></form>}
                <form action={disconnectMonday}>{hidden}<button className={`${btnQuiet} text-red-700`}>Disconnect</button></form>
              </div>
            </div>
          )}
        </Card>
      </div>
    </Shell>
  );
}

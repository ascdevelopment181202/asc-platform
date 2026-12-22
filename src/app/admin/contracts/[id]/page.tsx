import Link from "next/link";
import { notFound } from "next/navigation";
import { getContract } from "@/lib/esign";
import { currentSigner, EVENT_LABEL, shortRef } from "@/lib/esign-pure";
import { env } from "@/lib/env";
import { btn, btnQuiet, fmt } from "../../ui";
import { remindContractAction, sendContractAction, voidContractAction } from "../actions";
import { ContractPill, SignerPill } from "../pill";

export const dynamic = "force-dynamic";

const OK: Record<string, string> = {
  created: "Contract saved as a draft. Send it when you're ready.",
  sent: "Sent. The first signer has their link by email.",
  reminded: "Reminder sent.",
  voided: "Contract withdrawn. Its signing links no longer work.",
};

export default async function ContractPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { id } = await params;
  const { ok, err } = await searchParams;
  const found = await getContract(id);
  if (!found) notFound();
  const { contract: c, signers, events } = found;
  const next = c.status === "sent" ? currentSigner(signers) : null;
  const byId = new Map(signers.map((s) => [s.id, s]));

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <Link href="/admin/contracts" className="text-sm text-neutral-500 hover:underline">
          ← Contracts
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{c.title}</h1>
          <ContractPill status={c.status} />
        </div>
        <p className="text-sm text-neutral-500">
          Ref {shortRef(c.id)} · {c.original_pages} page{c.original_pages === 1 ? "" : "s"} · created {fmt(c.created_at)}
        </p>
      </div>
      {ok && OK[ok] && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{OK[ok]}</p>}
      {err && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{err}</p>}

      <div className="flex flex-wrap gap-2">
        {c.status === "draft" && (
          <form action={sendContractAction}>
            <input type="hidden" name="id" value={c.id} />
            <button className={btn}>Send for signing</button>
          </form>
        )}
        {next && (
          <form action={remindContractAction}>
            <input type="hidden" name="id" value={c.id} />
            <button className={btnQuiet}>Remind {next.name.split(" ")[0]}</button>
          </form>
        )}
        <a href={`/admin/contracts/${c.id}/pdf?which=original`} className={btnQuiet}>
          Original PDF
        </a>
        {c.signed_path && (
          <a href={`/admin/contracts/${c.id}/pdf?which=signed`} className={btn}>
            Signed PDF
          </a>
        )}
        {(c.status === "draft" || c.status === "sent") && (
          <form action={voidContractAction}>
            <input type="hidden" name="id" value={c.id} />
            <button className={`${btnQuiet} text-red-700`}>Withdraw</button>
          </form>
        )}
      </div>

      <section className="rounded-xl border border-neutral-200 bg-white">
        <h2 className="border-b border-neutral-100 px-4 py-3 font-medium">Signers</h2>
        <ul>
          {signers.map((s, i) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 px-4 py-3 first:border-t-0">
              <div>
                <div className="font-medium">
                  {i + 1}. {s.name} <span className="font-normal text-neutral-500">{s.email}</span>
                </div>
                <div className="text-xs text-neutral-500">
                  {s.signed_at ? `Signed ${fmt(s.signed_at)} as "${s.typed_name}" from ${s.ip ?? "unknown IP"}` : s.viewed_at ? `Opened ${fmt(s.viewed_at)}` : s.sent_at ? `Emailed ${fmt(s.sent_at)}` : "Not sent yet"}
                  {s.decline_reason ? ` · Reason: ${s.decline_reason}` : ""}
                </div>
                {c.status === "sent" && s.status !== "signed" && (
                  <div className="mt-1 select-all break-all text-xs text-neutral-400">
                    {env.appUrl}/sign/{s.token}
                  </div>
                )}
              </div>
              <SignerPill status={s.status} />
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white">
        <h2 className="border-b border-neutral-100 px-4 py-3 font-medium">History</h2>
        <ol className="space-y-2 px-4 py-3 text-sm">
          {events.map((e) => (
            <li key={e.id} className="flex gap-3">
              <span className="w-28 shrink-0 text-neutral-500">{fmt(e.at)}</span>
              <span>
                {EVENT_LABEL[e.kind] ?? e.kind}
                {e.detail ? `: ${e.detail}` : e.signer_id ? `: ${byId.get(e.signer_id)?.name ?? ""}` : ""}
                {e.ip ? <span className="text-neutral-400"> · IP {e.ip}</span> : null}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {c.message && (
        <section className="rounded-xl border border-neutral-200 bg-white p-4 text-sm">
          <h2 className="mb-1 font-medium">Note sent with it</h2>
          <p className="whitespace-pre-wrap text-neutral-700">{c.message}</p>
        </section>
      )}
    </div>
  );
}

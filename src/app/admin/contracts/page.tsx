import Link from "next/link";
import { listContracts } from "@/lib/esign";
import { currentSigner } from "@/lib/esign-pure";
import { btn, fmt } from "../ui";
import { ContractPill } from "./pill";

export const dynamic = "force-dynamic";

export default async function ContractsPage() {
  const contracts = await listContracts();
  const waiting = contracts.filter((c) => c.status === "sent").length;
  const done = contracts.filter((c) => c.status === "completed").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Contracts</h1>
          <p className="text-sm text-neutral-600">
            Send a PDF to sign, track who has opened and signed it, and keep the signed copy. {waiting} waiting · {done} signed
          </p>
        </div>
        <Link href="/admin/contracts/new" className={btn}>
          New contract
        </Link>
      </div>

      {contracts.length === 0 ? (
        <p className="rounded-xl border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-500">No contracts yet. Upload your first PDF to send it for signing.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-4 py-2">Contract</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Waiting on</th>
                <th className="px-4 py-2">Sent</th>
                <th className="px-4 py-2">Completed</th>
              </tr>
            </thead>
            <tbody>
              {contracts.map((c) => {
                const next = c.status === "sent" ? currentSigner(c.signers) : null;
                return (
                  <tr key={c.id} className="border-t border-neutral-100 hover:bg-neutral-50">
                    <td className="px-4 py-3">
                      <Link href={`/admin/contracts/${c.id}`} className="font-medium hover:underline">
                        {c.title}
                      </Link>
                      <div className="text-xs text-neutral-500">{c.signers.map((s) => s.name).join(", ")}</div>
                    </td>
                    <td className="px-4 py-3">
                      <ContractPill status={c.status} />
                    </td>
                    <td className="px-4 py-3">{next ? `${next.name}${next.viewed_at ? " (opened)" : ""}` : "-"}</td>
                    <td className="px-4 py-3">{fmt(c.sent_at)}</td>
                    <td className="px-4 py-3">{fmt(c.completed_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

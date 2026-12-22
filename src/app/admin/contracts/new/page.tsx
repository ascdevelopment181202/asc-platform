import Link from "next/link";
import { db, type Client } from "@/lib/supabase";
import { clientLabel } from "@/lib/clients";
import { env } from "@/lib/env";
import { btn, input } from "../../ui";
import { createContractAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function NewContractPage({ searchParams }: { searchParams: Promise<{ client?: string; err?: string }> }) {
  const { client: clientId, err } = await searchParams;
  const { data } = await db().from("clients").select("id, business_name, full_name, first_name, email").order("created_at", { ascending: false }).limit(300);
  const clients = (data ?? []) as Pick<Client, "id" | "business_name" | "full_name" | "first_name" | "email">[];
  const chosen = clients.find((c) => c.id === clientId);

  const rows = [
    { name: chosen?.full_name ?? "", email: chosen?.email ?? "", hint: "Your client signs first" },
    { name: "Ayush Chavan", email: env.adminEmail ?? "", hint: "Then you sign for ASC Development" },
    { name: "", email: "", hint: "Optional" },
  ];

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Link href="/admin/contracts" className="text-sm text-neutral-500 hover:underline">
          ← Contracts
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">New contract</h1>
        <p className="text-sm text-neutral-600">Upload the PDF, add who signs it and in what order. Each person gets a private link by email, and everyone gets the signed copy at the end.</p>
      </div>
      {err && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{err}</p>}

      <form action={createContractAction} className="space-y-5 rounded-xl border border-neutral-200 bg-white p-5">
        <label className="block space-y-1">
          <span className="text-sm font-medium">Title</span>
          <input name="title" required className={`${input} w-full`} placeholder="CRM build agreement" />
        </label>

        <label className="block space-y-1">
          <span className="text-sm font-medium">Client (optional)</span>
          <select name="clientId" defaultValue={chosen?.id ?? ""} className={`${input} w-full`}>
            <option value="">Not linked to a client</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {clientLabel(c)}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-sm font-medium">The contract (PDF, up to 4 MB)</span>
          <input name="pdf" type="file" accept="application/pdf" required className="block w-full text-sm" />
        </label>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Signers, in order</legend>
          {rows.map((r, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr]">
              <input name={`name${i}`} defaultValue={r.name} placeholder={`Signer ${i + 1} name`} className={input} />
              <input name={`email${i}`} type="email" defaultValue={r.email} placeholder="Email" className={input} />
              <p className="-mt-1 text-xs text-neutral-500 sm:col-span-2">{r.hint}</p>
            </div>
          ))}
        </fieldset>

        <label className="block space-y-1">
          <span className="text-sm font-medium">Note in the email (optional)</span>
          <textarea name="message" rows={3} className={`${input} w-full`} placeholder="Here's the agreement we talked through on Tuesday." />
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="sendNow" defaultChecked /> Send to the first signer straight away
        </label>

        <button className={btn}>Create contract</button>
      </form>
    </div>
  );
}

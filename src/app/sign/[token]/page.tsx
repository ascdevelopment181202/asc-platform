import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { bySignerToken, markViewed } from "@/lib/esign";
import { cannotSign, currentSigner, shortRef, ukTime } from "@/lib/esign-pure";
import { declineAction, signAction } from "./actions";
import { SignBox } from "./signature";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign document · ASC Development", robots: { index: false, follow: false } };

export default async function SignPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ err?: string; done?: string }> }) {
  const { token } = await params;
  const { err, done } = await searchParams;
  const found = await bySignerToken(token);
  if (!found) notFound();
  const { contract: c, signers, signer: me } = found;
  const h = await headers();
  await markViewed(token, h.get("x-forwarded-for")?.split(",")[0]?.trim() || null);

  const blocked = cannotSign(c, signers, me.id);
  const turn = currentSigner(signers);
  const others = signers.filter((s) => s.id !== me.id);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="font-semibold">ASC Development</div>
          <div className="text-xs text-slate-500">Ref {shortRef(c.id)} · secure signing</div>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 lg:grid-cols-[1fr_340px]">
        <section className="space-y-3">
          <h1 className="text-xl font-semibold">{c.title}</h1>
          <p className="text-sm text-slate-600">
            Hi {me.name.split(" ")[0]}, please read the document below{blocked ? "" : ", then sign on the right"}.{" "}
            <a href={`/sign/${token}/pdf`} target="_blank" rel="noreferrer" className="underline">
              Open full screen
            </a>
          </p>
          <iframe src={`/sign/${token}/pdf#view=FitH`} title={c.title} className="h-[72vh] w-full rounded-xl border border-slate-200 bg-white" />
        </section>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          {done || me.status === "signed" ? (
            <div className="rounded-xl border border-green-200 bg-green-50 p-5">
              <h2 className="font-semibold text-green-900">Signed, thank you</h2>
              <p className="mt-1 text-sm text-green-900">
                {c.status === "completed"
                  ? "Everyone has signed. A signed copy is on its way to your inbox, and you can download it here any time."
                  : `You signed ${me.signed_at ? ukTime(me.signed_at) : ""}. We'll email you the signed copy once ${turn?.name ?? "everyone else"} has signed.`}
              </p>
              {c.status === "completed" && (
                <a href={`/sign/${token}/pdf`} className="mt-3 inline-block rounded-lg bg-green-800 px-3 py-2 text-sm font-medium text-white">
                  Download signed copy
                </a>
              )}
            </div>
          ) : blocked ? (
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold">Nothing to sign right now</h2>
              <p className="mt-1 text-sm text-slate-600">{blocked}</p>
              {turn && turn.id !== me.id && c.status === "sent" && <p className="mt-2 text-sm text-slate-600">Waiting for {turn.name} to sign first. We&apos;ll email you when it&apos;s your turn.</p>}
            </div>
          ) : (
            <>
              <form action={signAction} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
                <input type="hidden" name="token" value={token} />
                {err && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-800">{err}</p>}
                <label className="block space-y-1">
                  <span className="text-sm font-medium">Your full name</span>
                  <input name="typedName" required defaultValue={me.name} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
                </label>
                <div className="space-y-1">
                  <span className="text-sm font-medium">Your signature</span>
                  <SignBox />
                </div>
                <label className="flex items-start gap-2 text-sm text-slate-700">
                  <input type="checkbox" name="agree" required className="mt-1" />
                  <span>I have read this document and agree to sign it electronically. My electronic signature is as binding as my handwritten one.</span>
                </label>
                <button className="w-full rounded-lg bg-slate-900 px-4 py-3 font-medium text-white hover:bg-slate-700">Sign document</button>
              </form>

              <details className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
                <summary className="cursor-pointer text-slate-600">Don&apos;t want to sign?</summary>
                <form action={declineAction} className="mt-3 space-y-2">
                  <input type="hidden" name="token" value={token} />
                  <textarea name="reason" rows={3} placeholder="Let us know why (optional)" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
                  <button className="rounded-lg border border-red-300 px-3 py-2 text-red-700 hover:bg-red-50">Decline to sign</button>
                </form>
              </details>
            </>
          )}

          {others.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
              <h3 className="mb-2 font-medium">Also signing</h3>
              <ul className="space-y-1 text-slate-600">
                {others.map((s) => (
                  <li key={s.id}>
                    {s.name} · {s.status === "signed" ? "signed" : s.status === "declined" ? "declined" : "not signed yet"}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-xs text-slate-400">Your name, signature, the time and your IP address are recorded on a signature certificate attached to the signed copy.</p>
        </aside>
      </div>
    </main>
  );
}

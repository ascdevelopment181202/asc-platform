import { enquiryFacts } from "@/lib/enquiry-pure";
import type { EnquiryView } from "@/lib/enquiry-view";

/** A website quote request exactly as the customer filled it in: what they asked for, their words and their photos. */
export function EnquiryCard({ e, when }: { e: EnquiryView; when: string }) {
  const facts = enquiryFacts(e);
  return (
    <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3 text-neutral-900">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-800">Website quote request · {when}</p>
      {(e.service || e.postcode) && <p className="mt-1 text-base font-semibold">{[e.service, e.postcode].filter(Boolean).join(" · ")}</p>}
      {e.message && <p className="mt-2 whitespace-pre-wrap rounded-xl bg-white px-3 py-2 text-sm">{e.message}</p>}
      {!!facts.length && (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          {facts.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-neutral-500">{k}</dt>
              <dd className="min-w-0 break-words font-medium">
                {k === "Phone" ? <a href={`tel:${v.replace(/\s+/g, "")}`} className="underline">{v}</a> : k === "Email" ? <a href={`mailto:${v}`} className="underline">{v}</a> : v}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {!!e.photoUrls.length && (
        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {e.photoUrls.map((u, n) => (
            <a key={n} href={u} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt={`Photo ${n + 1} sent with the quote request`} className="h-32 w-full object-cover" />
            </a>
          ))}
        </div>
      )}
      {!!e.photoUrls.length && <p className="mt-1 text-[11px] text-neutral-500">Tap a photo to open it full size.</p>}
    </div>
  );
}

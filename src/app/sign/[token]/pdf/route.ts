import { bySignerToken, contractPdf } from "@/lib/esign";

/** The document for a signer: the signed copy once everyone has signed, otherwise the original. */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await bySignerToken(token);
  if (!found || found.contract.status === "void") return new Response("Not found", { status: 404 });
  const { bytes, name } = await contractPdf(found.contract);
  return new Response(Buffer.from(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${name}"`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex",
    },
  });
}

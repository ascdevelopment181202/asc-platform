import { contractPdf, getContract } from "@/lib/esign";

// Behind the /admin Basic auth in src/proxy.ts.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = await getContract(id);
  if (!found) return new Response("Not found", { status: 404 });
  const which = new URL(request.url).searchParams.get("which") === "signed" ? "signed" : "original";
  if (which === "signed" && !found.contract.signed_path) return new Response("Not signed yet", { status: 404 });
  const { bytes, name } = await contractPdf(found.contract, which);
  return new Response(Buffer.from(bytes), {
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${name}"`, "cache-control": "private, no-store" },
  });
}

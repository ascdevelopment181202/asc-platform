"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createContract, remindContract, sendContract, voidContract } from "@/lib/esign";
import { validSigner } from "@/lib/esign-pure";

// Every route under /admin is behind the Basic auth in src/proxy.ts, including these actions.

const back = (id: string, q: string) => redirect(`/admin/contracts/${id}?${q}`);
const msg = (e: unknown) => encodeURIComponent(e instanceof Error ? e.message : "Something went wrong.");

export async function createContractAction(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  const file = formData.get("pdf");
  const signers: { name: string; email: string }[] = [];
  for (let i = 0; i < 4; i++) {
    const name = String(formData.get(`name${i}`) ?? "").trim();
    const email = String(formData.get(`email${i}`) ?? "").trim();
    if (!name && !email) continue;
    if (!validSigner(name, email)) redirect(`/admin/contracts/new?err=${encodeURIComponent(`Check signer ${i + 1}'s name and email.`)}`);
    signers.push({ name, email });
  }
  if (!title) redirect(`/admin/contracts/new?err=${encodeURIComponent("Give the contract a title.")}`);
  if (!(file instanceof File) || file.size === 0) redirect(`/admin/contracts/new?err=${encodeURIComponent("Attach the contract as a PDF.")}`);
  if (!signers.length) redirect(`/admin/contracts/new?err=${encodeURIComponent("Add at least one signer.")}`);

  let id: string;
  try {
    id = await createContract({
      title,
      clientId: String(formData.get("clientId") ?? "") || null,
      message: String(formData.get("message") ?? ""),
      pdf: new Uint8Array(await (file as File).arrayBuffer()),
      signers,
    });
  } catch (e) {
    redirect(`/admin/contracts/new?err=${msg(e)}`);
  }
  if (formData.get("sendNow") === "on") {
    try {
      await sendContract(id);
    } catch (e) {
      back(id, `err=${msg(e)}`);
    }
    revalidatePath("/admin/contracts");
    back(id, "ok=sent");
  }
  revalidatePath("/admin/contracts");
  back(id, "ok=created");
}

export async function sendContractAction(formData: FormData) {
  const id = String(formData.get("id"));
  try {
    await sendContract(id);
  } catch (e) {
    back(id, `err=${msg(e)}`);
  }
  revalidatePath("/admin/contracts", "layout");
  back(id, "ok=sent");
}

export async function remindContractAction(formData: FormData) {
  const id = String(formData.get("id"));
  try {
    await remindContract(id);
  } catch (e) {
    back(id, `err=${msg(e)}`);
  }
  revalidatePath("/admin/contracts", "layout");
  back(id, "ok=reminded");
}

export async function voidContractAction(formData: FormData) {
  const id = String(formData.get("id"));
  await voidContract(id);
  revalidatePath("/admin/contracts", "layout");
  back(id, "ok=voided");
}

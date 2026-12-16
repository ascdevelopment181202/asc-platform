"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { declineContract, signContract } from "@/lib/esign";

const msg = (e: unknown) => encodeURIComponent(e instanceof Error ? e.message : "Something went wrong.");

async function who() {
  const h = await headers();
  return { ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip"), userAgent: h.get("user-agent") };
}

export async function signAction(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  if (formData.get("agree") !== "on") redirect(`/sign/${token}?err=${encodeURIComponent("Tick the box to agree to sign electronically.")}`);
  const signature = String(formData.get("signature") ?? "");
  if (!signature) redirect(`/sign/${token}?err=${encodeURIComponent("Draw your signature in the box.")}`);
  try {
    await signContract(token, { typedName: String(formData.get("typedName") ?? ""), signaturePng: signature, ...(await who()) });
  } catch (e) {
    redirect(`/sign/${token}?err=${msg(e)}`);
  }
  redirect(`/sign/${token}?done=1`);
}

export async function declineAction(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  try {
    await declineContract(token, String(formData.get("reason") ?? ""), (await who()).ip);
  } catch (e) {
    redirect(`/sign/${token}?err=${msg(e)}`);
  }
  redirect(`/sign/${token}`);
}

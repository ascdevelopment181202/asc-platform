"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, type Client } from "@/lib/supabase";
import { replyToReview, suggestReply, type GoogleReview } from "@/lib/google-reviews";
import { kvGet, kvSet } from "@/lib/seo/store";

// Every route under /admin is behind the Basic auth in src/proxy.ts, including these actions.

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const done = (msg: string): never => {
  revalidatePath("/admin");
  redirect(`/admin?msg=${encodeURIComponent(msg)}#queue`);
};

async function load(id: string) {
  const { data: rv } = await db().from("google_reviews").select("*").eq("id", id).maybeSingle<GoogleReview>();
  const { data: c } = rv ? await db().from("clients").select("*").eq("id", rv.client_id).maybeSingle<Client>() : { data: null };
  return { rv, c };
}

export async function postReviewReply(f: FormData) {
  const { rv, c } = await load(str(f, "id"));
  const text = str(f, "reply").slice(0, 4000);
  if (!rv || !c) done("That review is no longer there.");
  if (!text) done("Write a reply first, or press Write a reply.");
  let msg = "Reply posted on Google.";
  try {
    await replyToReview(c!, rv!, text);
  } catch (e) {
    msg = `Google didn't take the reply: ${e instanceof Error ? e.message : e}`;
  }
  done(msg);
}

export async function draftReviewReply(f: FormData) {
  const { rv, c } = await load(str(f, "id"));
  if (!rv || !c) done("That review is no longer there.");
  const draft = await suggestReply(c!, rv!);
  await db().from("google_reviews").update({ draft_reply: draft }).eq("id", rv!.id);
  done("Reply written. Check it, then post it.");
}

export async function skipReview(f: FormData) {
  // Kept apart from the review itself, so the client's own app still shows it as unanswered.
  const skipped = (await kvGet<string[]>("today:skipped_reviews")) ?? [];
  await kvSet("today:skipped_reviews", [...skipped, str(f, "id")].slice(-500));
  done("Skipped. It won't show here again.");
}

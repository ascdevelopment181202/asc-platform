import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { gapi, businessMetrics } from "@/lib/google";
import { getLocation, listPosts, createPost, deletePost, addPhoto, searchKeywords, v4Path, withUtm, type RawLocation } from "@/lib/seo/gbp";
import { getSettings, kvGet, logChange } from "@/lib/seo/store";
import { notifyClient } from "@/lib/push";
import type { SeoConfig } from "@/lib/seo/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Google Business Profile bridge for ASC's scheduled Claude agents.
 *
 * POST {clientId, op, ...} with "authorization: Bearer <token>". The token's SHA-256 must match the
 * hex value stored in seo_kv under "agent:gbp_token_sha256", and the client must have
 * config.agentGbp === true and a connected config.gbpLocation. Every write is logged to
 * seo_changes with what it replaced, so it can be undone. The business name, phone number,
 * address and opening status are never changed from here.
 */

const INFO = "https://mybusinessbusinessinformation.googleapis.com/v1";
const V4 = "https://mybusiness.googleapis.com/v4";
const DAY = 86_400_000;

/** Profile fields the agent may change, and the read mask used to save the old value first. */
const PATCHABLE: Record<string, string> = {
  "profile.description": "profile",
  categories: "categories",
  serviceItems: "serviceItems",
  serviceArea: "serviceArea",
  regularHours: "regularHours",
  specialHours: "specialHours",
  moreHours: "moreHours",
  websiteUri: "websiteUri",
  labels: "labels",
};

type Body = {
  clientId?: string;
  op?: string;
  mask?: string;
  body?: Record<string, unknown>;
  validateOnly?: boolean;
  summary?: string;
  url?: string;
  photoUrl?: string;
  actionType?: string;
  name?: string;
  sourceUrl?: string;
  category?: string;
  reviewId?: string;
  comment?: string;
  days?: number;
  filter?: string;
  attributeMask?: string;
  attributes?: unknown[];
  pageToken?: string;
  why?: string;
};

function authorised(header: string | null, wantHex: string | null): boolean {
  if (!header?.startsWith("Bearer ") || !wantHex) return false;
  const got = createHash("sha256").update(header.slice(7).trim()).digest();
  const want = Buffer.from(wantHex, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

export async function POST(request: Request) {
  if (!authorised(request.headers.get("authorization"), await kvGet<string>("agent:gbp_token_sha256"))) return bad("unauthorised", 401);
  const b = (await request.json().catch(() => ({}))) as Body;
  if (!b.clientId || !b.op) return bad("clientId and op are required");
  const s = await getSettings(b.clientId);
  const cfg = s?.config as (SeoConfig & { agentGbp?: boolean }) | undefined;
  if (!s || !cfg?.agentGbp) return bad("this client has not switched on the agent profile bridge", 403);
  const location = cfg.gbpLocation;
  if (!location) return bad("no Business Profile is connected for this client", 409);
  const why = (b.why ?? "").slice(0, 300);

  try {
    switch (b.op) {
      // ---------- reading ----------
      case "location": {
        const loc = await gapi<RawLocation & Record<string, unknown>>(`${INFO}/${location}?readMask=name,title,categories,profile,regularHours,specialHours,moreHours,serviceArea,serviceItems,websiteUri,phoneNumbers,metadata,latlng,storefrontAddress,openInfo,labels`);
        const attributes = await gapi(`${INFO}/${location}/attributes`).catch((e) => ({ error: String(e) }));
        return NextResponse.json({ ok: true, location: loc, attributes });
      }
      case "categories.search": {
        const q = new URLSearchParams({ regionCode: "GB", languageCode: "en", view: "BASIC", pageSize: "50", filter: `displayName=${b.filter ?? ""}` });
        if (b.pageToken) q.set("pageToken", b.pageToken);
        return NextResponse.json({ ok: true, ...(await gapi<Record<string, unknown>>(`${INFO}/categories?${q}`)) });
      }
      case "attributes.available": {
        const q = new URLSearchParams({ parent: location, languageCode: "en", pageSize: "200" });
        return NextResponse.json({ ok: true, ...(await gapi<Record<string, unknown>>(`${INFO}/attributes?${q}`)) });
      }
      case "insights": {
        const days = Math.min(Math.max(b.days ?? 28, 7), 540);
        const daily = await businessMetrics(location, new Date(Date.now() - days * DAY), new Date(Date.now() - 2 * DAY));
        const keywords = await searchKeywords(location).catch(() => []);
        return NextResponse.json({ ok: true, daily, keywords });
      }
      case "posts.list": {
        const path = await v4Path(location, cfg.gbpAccount);
        if (!path) return bad("could not find the account that owns this profile", 409);
        const r = await gapi<{ localPosts?: unknown[] }>(`${V4}/${path}/localPosts?pageSize=100`).catch(async () => ({ localPosts: await listPosts(path) }));
        return NextResponse.json({ ok: true, posts: r.localPosts ?? [] });
      }
      case "media.list": {
        const path = await v4Path(location, cfg.gbpAccount);
        if (!path) return bad("could not find the account that owns this profile", 409);
        return NextResponse.json({ ok: true, ...(await gapi<Record<string, unknown>>(`${V4}/${path}/media?pageSize=100`)) });
      }
      case "reviews.list": {
        const path = await v4Path(location, cfg.gbpAccount);
        if (!path) return bad("could not find the account that owns this profile", 409);
        const q = new URLSearchParams({ pageSize: "50", orderBy: "updateTime desc" });
        if (b.pageToken) q.set("pageToken", b.pageToken);
        return NextResponse.json({ ok: true, ...(await gapi<Record<string, unknown>>(`${V4}/${path}/reviews?${q}`)) });
      }

      // ---------- writing (each logged with an undo) ----------
      case "patch": {
        const mask = b.mask ?? "";
        const parts = mask.split(",").map((m) => m.trim()).filter(Boolean);
        if (!parts.length || parts.some((m) => !(m in PATCHABLE))) return bad(`mask must be one or more of: ${Object.keys(PATCHABLE).join(", ")}`);
        if (!b.body) return bad("body is required");
        const before = await getLocation(location);
        if (!b.validateOnly && before.metadata?.hasPendingEdits) return bad("Google is still reviewing an earlier edit to this profile; try again later", 409);
        const read = await gapi<Record<string, unknown>>(`${INFO}/${location}?readMask=${[...new Set(parts.map((m) => PATCHABLE[m]))].join(",")}`);
        const after = await gapi<Record<string, unknown>>(`${INFO}/${location}?updateMask=${encodeURIComponent(parts.join(","))}${b.validateOnly ? "&validateOnly=true" : ""}`, { method: "PATCH", body: b.body });
        if (!b.validateOnly) await logChange({ clientId: b.clientId, target: "profile", summary: `Agent: profile ${parts.join(", ")} updated${why ? ` (${why})` : ""}`, before: read, after: b.body, undo: { type: "profile", location, mask: parts.join(","), body: read }, auto: true });
        return NextResponse.json({ ok: true, validateOnly: !!b.validateOnly, after });
      }
      case "attributes.update": {
        if (!b.attributeMask || !Array.isArray(b.attributes)) return bad("attributeMask and attributes are required");
        const before = await gapi(`${INFO}/${location}/attributes`);
        const after = await gapi(`${INFO}/${location}/attributes?attributeMask=${encodeURIComponent(b.attributeMask)}`, { method: "PATCH", body: { name: `${location}/attributes`, attributes: b.attributes } });
        await logChange({ clientId: b.clientId, target: "profile", summary: `Agent: profile attributes updated (${b.attributeMask})${why ? ` (${why})` : ""}`, before, after: b.attributes, undo: { type: "attributes", location, mask: b.attributeMask, body: before }, auto: true });
        return NextResponse.json({ ok: true, after });
      }
      case "posts.create": {
        if (!b.summary || b.summary.length < 50) return bad("summary of at least 50 characters is required");
        const path = await v4Path(location, cfg.gbpAccount);
        if (!path) return bad("could not find the account that owns this profile", 409);
        const actionType = ["LEARN_MORE", "BOOK", "CALL", "ORDER", "SIGN_UP"].includes(b.actionType ?? "") ? b.actionType! : "LEARN_MORE";
        const url = b.url ? withUtm(b.url) : cfg.domain ? withUtm(`https://${cfg.domain}`) : undefined;
        const post =
          actionType === "LEARN_MORE"
            ? await createPost(path, { summary: b.summary, url, photoUrl: b.photoUrl })
            : await gapi<{ name?: string; searchUrl?: string; state?: string }>(`${V4}/${path}/localPosts`, {
                method: "POST",
                body: { languageCode: "en-GB", topicType: "STANDARD", summary: b.summary.slice(0, 1500), callToAction: actionType === "CALL" ? { actionType } : { actionType, url }, ...(b.photoUrl ? { media: [{ mediaFormat: "PHOTO", sourceUrl: b.photoUrl }] } : {}) },
              });
        await logChange({ clientId: b.clientId, target: "profile", summary: `Agent: Google post published${why ? ` (${why})` : ""}`, before: null, after: { summary: b.summary, url, photoUrl: b.photoUrl, actionType }, undo: { type: "post", name: post.name ?? "" }, auto: true });
        await notifyClient(b.clientId, { title: "New post live on your Google profile", body: b.summary.slice(0, 140), url: post.searchUrl || "/" }).catch(() => null);
        return NextResponse.json({ ok: true, post });
      }
      case "posts.delete": {
        if (!b.name || !b.name.includes(`/${location}/localPosts/`)) return bad("name must be a post on this profile");
        await deletePost(b.name);
        await logChange({ clientId: b.clientId, target: "profile", summary: `Agent: Google post removed${why ? ` (${why})` : ""}`, before: { name: b.name }, after: null, undo: { type: "none" }, auto: true });
        return NextResponse.json({ ok: true });
      }
      case "media.add": {
        if (!b.sourceUrl?.startsWith("https://")) return bad("sourceUrl must be a public https image URL");
        const path = await v4Path(location, cfg.gbpAccount);
        if (!path) return bad("could not find the account that owns this profile", 409);
        const category = ["ADDITIONAL", "EXTERIOR", "AT_WORK", "TEAM", "COVER", "PROFILE", "LOGO"].includes(b.category ?? "") ? b.category! : "AT_WORK";
        const media = (await addPhoto(path, b.sourceUrl, category)) as { name?: string };
        await logChange({ clientId: b.clientId, target: "profile", summary: `Agent: photo added (${category})${why ? ` (${why})` : ""}`, before: null, after: { sourceUrl: b.sourceUrl, category }, undo: { type: "media", name: media?.name ?? "" }, auto: true });
        return NextResponse.json({ ok: true, media });
      }
      case "reviews.reply": {
        if (!b.reviewId || !b.comment || b.comment.length < 10) return bad("reviewId and a comment of at least 10 characters are required");
        const path = await v4Path(location, cfg.gbpAccount);
        if (!path) return bad("could not find the account that owns this profile", 409);
        await gapi(`${V4}/${path}/reviews/${encodeURIComponent(b.reviewId)}/reply`, { method: "PUT", body: { comment: b.comment.slice(0, 4000) } });
        await logChange({ clientId: b.clientId, target: "profile", summary: `Agent: review reply posted${why ? ` (${why})` : ""}`, before: null, after: { reviewId: b.reviewId, comment: b.comment }, undo: { type: "none" }, auto: true });
        return NextResponse.json({ ok: true });
      }
      default:
        return bad(`unknown op ${b.op}`);
    }
  } catch (err) {
    return bad(err instanceof Error ? err.message.slice(0, 500) : String(err), 502);
  }
}

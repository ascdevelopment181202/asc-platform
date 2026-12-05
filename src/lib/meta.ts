import "server-only";
import { db } from "./supabase";
import { env } from "./env";

// Facebook Messenger and Instagram DMs, through one Meta app ("ASC Inbox") that serves every client.
// Each client connects their Facebook Page once (admin, /admin/meta/start); the Page token never expires.

export const GRAPH = "https://graph.facebook.com/v25.0";
import { pickPages, type SocialChannel } from "./meta-pure";
export * from "./meta-pure";

export type MetaPage = { page_id: string; client_id: string; page_name: string | null; page_token: string; ig_user_id: string | null; ig_username: string | null };

export const metaEnv = {
  get appId() {
    const v = process.env.META_APP_ID?.trim();
    if (!v) throw new Error("Missing environment variable: META_APP_ID");
    return v;
  },
  get appSecret() {
    const v = process.env.META_APP_SECRET?.trim();
    if (!v) throw new Error("Missing environment variable: META_APP_SECRET");
    return v;
  },
  /** Any long random string; typed into the app's webhook settings so Meta can prove the endpoint is ours. */
  get verifyToken() {
    return process.env.META_VERIFY_TOKEN?.trim() || "";
  },
  /** Facebook Login for Business configuration, if the app uses one instead of plain scopes. */
  get loginConfigId() {
    return process.env.META_LOGIN_CONFIG_ID?.trim() || "";
  },
};

export const META_SCOPES = ["pages_show_list", "pages_manage_metadata", "pages_messaging", "pages_read_engagement", "instagram_basic", "instagram_manage_messages", "business_management"];



async function graph<T>(path: string, init?: RequestInit & { token?: string; params?: Record<string, string> }): Promise<T> {
  const url = new URL(path.startsWith("http") ? path : `${GRAPH}/${path.replace(/^\//, "")}`);
  for (const [k, v] of Object.entries(init?.params ?? {})) url.searchParams.set(k, v);
  if (init?.token) url.searchParams.set("access_token", init.token);
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; code?: number } };
  if (!res.ok || json.error) throw new Error(json.error?.message ?? `Meta returned ${res.status}`);
  return json;
}

export async function pageById(pageId: string): Promise<MetaPage | null> {
  const { data } = await db().from("meta_pages").select("*").eq("page_id", pageId).maybeSingle<MetaPage>();
  return data;
}
export async function pageByInstagram(igUserId: string): Promise<MetaPage | null> {
  const { data } = await db().from("meta_pages").select("*").eq("ig_user_id", igUserId).maybeSingle<MetaPage>();
  return data;
}
export async function pagesForClient(clientId: string): Promise<MetaPage[]> {
  const { data } = await db().from("meta_pages").select("*").eq("client_id", clientId).returns<MetaPage[]>();
  return data ?? [];
}

/** The customer's name, when Meta shares it. Never throws. */
export async function socialName(page: MetaPage, channel: SocialChannel, userId: string): Promise<string | null> {
  try {
    if (channel === "messenger") {
      const p = await graph<{ first_name?: string; last_name?: string; name?: string }>(userId, { token: page.page_token, params: { fields: "first_name,last_name" } });
      return [p.first_name, p.last_name].filter(Boolean).join(" ") || p.name || null;
    }
    const p = await graph<{ name?: string; username?: string }>(userId, { token: page.page_token, params: { fields: "name,username" } });
    return p.name || (p.username ? `@${p.username}` : null);
  } catch {
    return null;
  }
}

/**
 * Sends a reply in Messenger or Instagram from the client's Page. Meta only allows replies within 24 hours of the
 * customer's last message (standard messaging), which covers normal back and forth.
 */
export async function sendSocial(page: MetaPage, recipientId: string, text: string): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  try {
    const r = await graph<{ message_id: string }>(`${page.page_id}/messages`, {
      method: "POST",
      token: page.page_token,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ recipient: { id: recipientId }, messaging_type: "RESPONSE", message: { text: text.slice(0, 2000) } }),
    });
    return { ok: true, id: r.message_id };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: /outside of allowed window|24 hour/i.test(msg) ? "More than 24 hours since they last messaged, so Meta won't let a reply through. Ask them to message again, or call them." : msg };
  }
}

// ---------- Connecting a Page (admin) ----------

export function metaLoginUrl(state: string): string {
  const u = new URL("https://www.facebook.com/v25.0/dialog/oauth");
  u.searchParams.set("client_id", metaEnv.appId);
  u.searchParams.set("redirect_uri", `${env.appUrl}/admin/meta/callback`);
  u.searchParams.set("state", state);
  u.searchParams.set("response_type", "code");
  if (metaEnv.loginConfigId) u.searchParams.set("config_id", metaEnv.loginConfigId);
  else u.searchParams.set("scope", META_SCOPES.join(","));
  return u.toString();
}

type AccountRow = { id: string; name: string; access_token: string; instagram_business_account?: { id: string; username?: string } };

/** Swaps the login code for Page tokens and connects the Pages to a client. Returns what was connected. */
export async function connectMetaPages(clientId: string, businessName: string, code: string): Promise<string[]> {
  const short = await graph<{ access_token: string }>("oauth/access_token", { params: { client_id: metaEnv.appId, client_secret: metaEnv.appSecret, redirect_uri: `${env.appUrl}/admin/meta/callback`, code } });
  // A long-lived user token gives Page tokens that don't expire.
  const long = await graph<{ access_token: string }>("oauth/access_token", { params: { grant_type: "fb_exchange_token", client_id: metaEnv.appId, client_secret: metaEnv.appSecret, fb_exchange_token: short.access_token } }).catch(() => short);
  const accounts = await graph<{ data: AccountRow[] }>("me/accounts", { token: long.access_token, params: { fields: "id,name,access_token,instagram_business_account{id,username}", limit: "100" } });
  const pages = pickPages(accounts.data ?? [], businessName);
  if (!pages.length) throw new Error("No Facebook Pages came back. Tick the client's Page when Facebook asks which Pages to allow.");
  const done: string[] = [];
  for (const p of pages) {
    await graph(`${p.id}/subscribed_apps`, { method: "POST", token: p.access_token, params: { subscribed_fields: "messages,messaging_postbacks" } });
    const { error } = await db().from("meta_pages").upsert({ page_id: p.id, client_id: clientId, page_name: p.name, page_token: p.access_token, ig_user_id: p.instagram_business_account?.id ?? null, ig_username: p.instagram_business_account?.username ?? null, connected_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    done.push(p.instagram_business_account ? `${p.name} + Instagram @${p.instagram_business_account.username ?? p.instagram_business_account.id}` : p.name);
  }
  return done;
}


export async function disconnectMetaPage(pageId: string) {
  await db().from("meta_pages").delete().eq("page_id", pageId);
}

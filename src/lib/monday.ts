import "server-only";
import { db } from "@/lib/supabase";
import { leadColumnValues, leadItemName, leadUpdateBody, type MondayBoard, type MondayLead } from "@/lib/monday-pure";

export type MondaySettings = { token: string; account?: string; boardId?: string; boardName?: string; groupId?: string | null; lastError?: string | null; lastSentAt?: string | null };

const API = "https://api.monday.com/v2";

async function gql<T>(token: string, query: string, variables?: Record<string, unknown>): Promise<T> {
  const r = await fetch(API, { method: "POST", headers: { Authorization: token, "Content-Type": "application/json", "API-Version": "2024-10" }, body: JSON.stringify({ query, variables }), cache: "no-store", signal: AbortSignal.timeout(15000) });
  const j = (await r.json().catch(() => null)) as { data?: T; errors?: { message: string }[]; error_message?: string } | null;
  if (!r.ok || !j || j.errors?.length || j.error_message) throw new Error(j?.errors?.[0]?.message || j?.error_message || `Monday.com said ${r.status}`);
  return j.data as T;
}

export async function mondaySettings(clientId: string): Promise<MondaySettings | null> {
  const { data } = await db().from("client_integrations").select("monday").eq("client_id", clientId).maybeSingle<{ monday: MondaySettings | null }>();
  return data?.monday ?? null;
}

export async function saveMondaySettings(clientId: string, monday: MondaySettings | null) {
  await db().from("client_integrations").upsert({ client_id: clientId, monday, updated_at: new Date().toISOString() });
}

/** Checks a token and returns who it belongs to. */
export async function mondayWhoAmI(token: string) {
  const d = await gql<{ me: { name: string; email: string; account: { name: string } } }>(token, "query { me { name email account { name } } }");
  return `${d.me.account?.name ?? d.me.name} (${d.me.email})`;
}

export async function mondayBoards(token: string): Promise<MondayBoard[]> {
  const d = await gql<{ boards: MondayBoard[] }>(token, "query { boards(limit: 100, state: active, order_by: used_at) { id name type groups { id title } columns { id title type } } }");
  return (d.boards ?? []).filter((b) => !/^Subitems of/i.test(b.name) && (b as MondayBoard & { type?: string }).type !== "document");
}

/** Creates the lead on the client's board: an item with the matching columns filled, and the full enquiry as an update. Never throws. */
export async function pushLeadToMonday(clientId: string, lead: MondayLead): Promise<string> {
  const s = await mondaySettings(clientId).catch(() => null);
  if (!s?.token || !s.boardId) return "monday: not connected";
  try {
    const boards = await gql<{ boards: MondayBoard[] }>(s.token, "query ($id: [ID!]) { boards(ids: $id) { id name groups { id title } columns { id title type } } }", { id: [s.boardId] });
    const board = boards.boards?.[0];
    if (!board) throw new Error("The board was not found. It may have been deleted or the token changed.");
    const cols = leadColumnValues(board.columns, lead);
    const group = s.groupId && board.groups.some((g) => g.id === s.groupId) ? s.groupId : null;
    const made = await gql<{ create_item: { id: string } }>(s.token, "mutation ($board: ID!, $group: String, $name: String!, $cols: JSON) { create_item(board_id: $board, group_id: $group, item_name: $name, column_values: $cols, create_labels_if_missing: true) { id } }", { board: board.id, group, name: leadItemName(lead), cols: JSON.stringify(cols) });
    await gql(s.token, "mutation ($item: ID!, $body: String!) { create_update(item_id: $item, body: $body) { id } }", { item: made.create_item.id, body: leadUpdateBody(lead) }).catch(() => null);
    await saveMondaySettings(clientId, { ...s, lastError: null, lastSentAt: new Date().toISOString() });
    return `monday: item ${made.create_item.id}`;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await saveMondaySettings(clientId, { ...s, lastError: msg.slice(0, 300) }).catch(() => null);
    console.error("Monday push failed", clientId, msg);
    return `monday failed: ${msg}`;
  }
}

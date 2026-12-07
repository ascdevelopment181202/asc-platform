"use server";

import { redirect } from "next/navigation";
import { mondayBoards, mondaySettings, mondayWhoAmI, pushLeadToMonday, saveMondaySettings } from "@/lib/monday";
import { clientFromForm } from "../../../m/[token]/data";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const back = (token: string, msg: string, type: "ok" | "err" = "ok"): never => redirect(`/crm/${token}/settings?${type}=${encodeURIComponent(msg)}`);

export async function connectMonday(f: FormData) {
  const c = await clientFromForm(f);
  const token = str(f, "mondayToken");
  if (token.length < 20) back(c.dashboard_token, "That doesn't look like a Monday.com API token. Copy the whole token and try again.", "err");
  let account = "";
  try {
    account = await mondayWhoAmI(token);
  } catch {
    back(c.dashboard_token, "Monday.com didn't accept that token. Copy it again from Developers, My access tokens.", "err");
  }
  await saveMondaySettings(c.id, { token, account });
  back(c.dashboard_token, "Connected. Now pick the board your leads should go to.");
}

export async function chooseMondayBoard(f: FormData) {
  const c = await clientFromForm(f);
  const s = await mondaySettings(c.id);
  if (!s?.token) back(c.dashboard_token, "Connect Monday.com first.", "err");
  const [boardId, groupId] = str(f, "board").split("|");
  const boards = await mondayBoards(s!.token).catch(() => []);
  const board = boards.find((b) => b.id === boardId);
  if (!board) back(c.dashboard_token, "Pick a board from the list.", "err");
  await saveMondaySettings(c.id, { ...s!, boardId: board!.id, boardName: board!.name, groupId: groupId || null, lastError: null });
  back(c.dashboard_token, `Website leads will now go to "${board!.name}". Send a test lead to check.`);
}

export async function testMonday(f: FormData) {
  const c = await clientFromForm(f);
  const out = await pushLeadToMonday(c.id, { name: "Test lead (from your CRM)", phone: "+447700900000", email: "test@example.com", postcode: "BL1 1AA", service: "Roof cleaning", message: "This is a test from your CRM settings. You can delete this item.", photos: 0, page: "/", crmUrl: null, date: new Date().toISOString().slice(0, 10) });
  if (out.startsWith("monday: item")) back(c.dashboard_token, "Test lead sent. Check your Monday.com board.");
  back(c.dashboard_token, out.replace(/^monday failed: /, "Monday.com said: "), "err");
}

export async function disconnectMonday(f: FormData) {
  const c = await clientFromForm(f);
  await saveMondaySettings(c.id, null);
  back(c.dashboard_token, "Monday.com disconnected. Leads stay in this CRM.");
}

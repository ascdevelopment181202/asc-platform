import { test } from "node:test";
import assert from "node:assert/strict";
import { leadColumnValues, leadItemName, leadUpdateBody, type MondayColumn } from "./monday-pure";

const lead = { name: "Jane Smith", phone: "+447700900111", email: "jane@example.com", postcode: "BL1 4AB", service: "Roof cleaning", message: "Moss <everywhere>", photos: 2, page: "/", crmUrl: "https://app.ascdev.tech/crm/x/c/y", date: "2026-12-07" };

test("fills columns by type and title", () => {
  const cols: MondayColumn[] = [
    { id: "name", title: "Name", type: "name" }, { id: "phone_1", title: "Phone", type: "phone" }, { id: "email_1", title: "Email", type: "email" },
    { id: "text_pc", title: "Postcode", type: "text" }, { id: "status_svc", title: "Service", type: "status" }, { id: "long_msg", title: "Notes", type: "long_text" },
    { id: "status_src", title: "Lead source", type: "status" }, { id: "date_1", title: "Date received", type: "date" }, { id: "status_main", title: "Status", type: "status" },
  ];
  const v = leadColumnValues(cols, lead);
  assert.deepEqual(v.phone_1, { phone: "+447700900111", countryShortName: "GB" });
  assert.deepEqual(v.email_1, { email: "jane@example.com", text: "jane@example.com" });
  assert.equal(v.text_pc, "BL1 4AB");
  assert.deepEqual(v.status_svc, { label: "Roof cleaning" });
  assert.deepEqual(v.long_msg, { text: "Moss <everywhere>" });
  assert.deepEqual(v.status_src, { label: "Website" });
  assert.deepEqual(v.date_1, { date: "2026-12-07" });
  assert.equal(v.status_main, undefined, "the main status column is left for the owner");
});

test("text columns get phone and email when there are no typed columns", () => {
  const v = leadColumnValues([{ id: "t1", title: "Phone number", type: "text" }, { id: "t2", title: "E-mail", type: "text" }], lead);
  assert.equal(v.t1, "+447700900111");
  assert.equal(v.t2, "jane@example.com");
});

test("item name and update", () => {
  assert.equal(leadItemName(lead), "Jane Smith · Roof cleaning · BL1 4AB");
  const body = leadUpdateBody(lead);
  assert.match(body, /Moss &lt;everywhere&gt;/);
  assert.match(body, /2 attached/);
});

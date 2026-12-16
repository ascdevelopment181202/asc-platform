import { test } from "node:test";
import assert from "node:assert/strict";
import { cannotSign, currentSigner, shortRef, validSigner } from "./esign-pure";

const signers = [
  { id: "b", position: 1, status: "waiting" as const },
  { id: "a", position: 0, status: "sent" as const },
];

test("signers go in order", () => {
  assert.equal(currentSigner(signers)?.id, "a");
  assert.equal(currentSigner([signers[0], { ...signers[1], status: "signed" as const }])?.id, "b");
  assert.equal(currentSigner([{ id: "a", position: 0, status: "signed" as const }]), null);
});

test("only the right person signs, at the right time", () => {
  assert.equal(cannotSign({ status: "sent" }, signers, "a"), null);
  assert.match(cannotSign({ status: "sent" }, signers, "b") ?? "", /not your turn/);
  assert.match(cannotSign({ status: "void" }, signers, "a") ?? "", /withdrawn/);
  assert.match(cannotSign({ status: "completed" }, signers, "a") ?? "", /already/);
  assert.match(cannotSign({ status: "sent" }, signers, "zzz") ?? "", /isn't valid/);
});

test("checks names and emails", () => {
  assert.equal(validSigner("Paul Dorning", "paul@example.com"), true);
  assert.equal(validSigner("P", "paul@example.com"), false);
  assert.equal(validSigner("Paul", "paul@"), false);
});

test("makes a short reference", () => {
  assert.equal(shortRef("5aade89d-78be-41ec-87f9-a6f6935ccf15"), "5AADE89D");
});

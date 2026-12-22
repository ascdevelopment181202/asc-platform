/** Rules for e-signing that don't touch the database, so they can be tested on their own. */

export type SignerStatus = "waiting" | "sent" | "viewed" | "signed" | "declined";
export type ContractStatus = "draft" | "sent" | "completed" | "declined" | "void";
export type SignerLite = { id: string; position: number; status: SignerStatus };

/** Whose turn it is: the first signer, in order, who hasn't signed yet. Null once everyone has. */
export function currentSigner<T extends SignerLite>(signers: T[]): T | null {
  return [...signers].sort((a, b) => a.position - b.position).find((s) => s.status !== "signed") ?? null;
}

/** Why this signer can't sign right now, or null if they can. */
export function cannotSign(contract: { status: ContractStatus }, signers: SignerLite[], signerId: string): string | null {
  if (contract.status === "void") return "This document has been withdrawn.";
  if (contract.status === "completed") return "This document has already been signed by everyone.";
  if (contract.status === "declined") return "This document was declined, so it can no longer be signed.";
  if (contract.status !== "sent") return "This document hasn't been sent for signing yet.";
  const me = signers.find((s) => s.id === signerId);
  if (!me) return "This signing link isn't valid.";
  if (me.status === "signed") return "You've already signed this document.";
  if (me.status === "declined") return "You declined this document.";
  const turn = currentSigner(signers);
  if (turn && turn.id !== signerId) return "It's not your turn to sign yet.";
  return null;
}

/** A plain check of a name and email typed into the send form. */
export function validSigner(name: string, email: string): boolean {
  return name.trim().length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/** "16 Dec 2026, 15:52" in UK time, for certificates and emails. */
export function ukTime(iso: string | Date): string {
  return new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** The short reference printed on every page: the first 8 characters of the contract id, upper case. */
export const shortRef = (id: string) => id.replace(/-/g, "").slice(0, 8).toUpperCase();

export const EVENT_LABEL: Record<string, string> = {
  created: "Created",
  sent: "Sent for signing",
  emailed: "Signing link emailed",
  reminded: "Reminder emailed",
  viewed: "Opened",
  signed: "Signed",
  declined: "Declined",
  completed: "Completed, signed copy emailed to everyone",
  voided: "Withdrawn",
};

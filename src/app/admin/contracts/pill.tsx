import type { ContractStatus, SignerStatus } from "@/lib/esign-pure";

const C: Record<ContractStatus, [string, string]> = {
  draft: ["Draft", "bg-neutral-200 text-neutral-700"],
  sent: ["Out for signing", "bg-amber-100 text-amber-800"],
  completed: ["Signed", "bg-green-100 text-green-800"],
  declined: ["Declined", "bg-red-100 text-red-800"],
  void: ["Withdrawn", "bg-neutral-200 text-neutral-500"],
};
const S: Record<SignerStatus, [string, string]> = {
  waiting: ["Waiting their turn", "bg-neutral-100 text-neutral-600"],
  sent: ["Emailed", "bg-blue-100 text-blue-800"],
  viewed: ["Opened", "bg-amber-100 text-amber-800"],
  signed: ["Signed", "bg-green-100 text-green-800"],
  declined: ["Declined", "bg-red-100 text-red-800"],
};

const pill = ([label, cls]: [string, string]) => <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>{label}</span>;
export const ContractPill = ({ status }: { status: ContractStatus }) => pill(C[status]);
export const SignerPill = ({ status }: { status: SignerStatus }) => pill(S[status]);

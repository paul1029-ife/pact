import type { ChainAgreement } from "./chain";
import type { Tone } from "@/components/ui";

/** Human-readable status shared by list and detail views. */
export function agreementLabel(a: ChainAgreement): string {
  if (a.status === "completed") return "Completed";
  if (a.status === "refunded") return "Refunded";
  if (a.status === "initialized") return "Awaiting funding";
  if (a.refundRequester) return "Refund pending";
  if (a.milestones.some((m) => m.submitted && !m.released))
    return "Ready for review";
  return "In progress";
}
export function agreementTone(a: ChainAgreement): Tone {
  if (a.status === "completed") return "success";
  if (a.status === "refunded") return "neutral";
  if (a.refundRequester) return "danger";
  if (a.milestones.some((m) => m.submitted && !m.released)) return "warning";
  return "accent";
}

import type { PilotMatterStatus } from "@/lib/pilot/schemas";

export const pilotDemoStageIds = ["contract", "scenarios", "expectations", "divergence", "retest"] as const;
export type PilotDemoStageId = (typeof pilotDemoStageIds)[number];

const statusOrder: PilotMatterStatus[] = [
  "MATTER_CREATED", "PAYMENT_CONFIRMED", "BUYER_AUTHORITY_CONFIRMED", "COUNTERPARTY_INVITED",
  "BILATERAL_PARTICIPATION_CONFIRMED", "DOCUMENT_VERSION_LOCKED", "CLAUSES_SELECTED",
  "SCENARIOS_APPROVED", "RESPONSES_SEALED", "NORMALISATIONS_CONFIRMED", "REVEAL_AUTHORISED",
  "SYMMETRIC_REVEAL", "DIVERGENCES_CLASSIFIED", "REVISION_DRAFTED", "REVISION_RETESTED",
  "ACKNOWLEDGMENT_SIGNED", "MATTER_CLOSED",
];

const requiredStatus: Record<PilotDemoStageId, PilotMatterStatus> = {
  contract: "DOCUMENT_VERSION_LOCKED",
  scenarios: "CLAUSES_SELECTED",
  expectations: "SCENARIOS_APPROVED",
  divergence: "NORMALISATIONS_CONFIRMED",
  retest: "DIVERGENCES_CLASSIFIED",
};

export function canVisitPilotStage(status: PilotMatterStatus, stage: PilotDemoStageId): boolean {
  const current = statusOrder.indexOf(status);
  const required = statusOrder.indexOf(requiredStatus[stage]);
  return current >= required;
}

export function isPilotStageComplete(status: PilotMatterStatus, stage: PilotDemoStageId): boolean {
  const nextIndex = pilotDemoStageIds.indexOf(stage) + 1;
  return nextIndex === pilotDemoStageIds.length
    ? status === "MATTER_CLOSED"
    : canVisitPilotStage(status, pilotDemoStageIds[nextIndex]);
}

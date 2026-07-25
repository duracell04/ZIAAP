import { digest } from "@/lib/pilot/digest";
import type {
  AuthorityGrant,
  ClauseVersion,
  DocumentVersion,
  Participant,
  PilotMatter,
  ScenarioClassification,
  ScenarioVersion,
  SyntheticActor,
} from "@/lib/pilot/schemas";

export const PILOT_ACTOR_TOKENS = {
  buyer: "synthetic-buyer-token-c05",
  counterparty: "synthetic-counterparty-token-c05",
  counsel: "synthetic-counsel-token-c05",
  system: "synthetic-system-token-c05",
  reviewer: "synthetic-reviewer-token-c05",
} as const;

export const PILOT_ACTOR_IDS = {
  buyer: "actor-buyer-northstar",
  counterparty: "actor-counterparty-orbit",
  counsel: "actor-counsel-avery",
  system: "actor-system-fixture",
  reviewer: "actor-reviewer-synthetic",
} as const;

function versionedDocument(
  id: string,
  documentType: DocumentVersion["documentType"],
  title: string,
  version: number,
  precedenceRank: number,
  text: string,
): DocumentVersion {
  return {
    id,
    documentType,
    title,
    version,
    text,
    digest: digest({ id, version, text }),
    immutable: true,
    synthetic: true,
    precedenceRank,
  };
}

export const PILOT_DOCUMENTS: DocumentVersion[] = [
  versionedDocument(
    "doc-msa-v12",
    "MSA",
    "Northstar–Orbit Systems Integration MSA",
    12,
    1,
    "The MSA controls unless a schedule expressly identifies the provision it overrides. Acceptance, dependency relief and change control operate with the linked schedules identified below. All text is internally authored synthetic material.",
  ),
  versionedDocument(
    "doc-sow-v7",
    "SOW",
    "ERP Integration Statement of Work",
    7,
    2,
    "Orbit will configure and integrate the ERP platform. Northstar supplies the test environment, identity-provider access and named reviewers by the dependency dates. The SOW is subordinate to the MSA and any expressly controlling schedule.",
  ),
  versionedDocument(
    "doc-acceptance-v4",
    "ACCEPTANCE_SCHEDULE",
    "Acceptance Schedule",
    4,
    3,
    "A deliverable is accepted on a signed certificate or five business days after test completion unless Northstar reports a Severity 1 defect. The schedule does not state whether unresolved Severity 2 defects prevent deemed acceptance.",
  ),
  versionedDocument(
    "doc-responsibility-v3",
    "RESPONSIBILITY_MATRIX",
    "Responsibility Matrix",
    3,
    4,
    "Northstar owns test-environment availability and coordinates its identity provider. Orbit owns integration configuration. Delay relief requires timely notice and proof of critical-path impact.",
  ),
  versionedDocument(
    "doc-change-v5",
    "CHANGE_CONTROL_SCHEDULE",
    "Change-Control Schedule",
    5,
    5,
    "No scope, fee or timetable change is effective without a written change order signed by both parties. Workshop notes may document requirements but are not identified as change orders.",
  ),
  versionedDocument(
    "doc-payment-v2",
    "MILESTONE_PAYMENT_SCHEDULE",
    "Milestone-Payment Schedule",
    2,
    6,
    "The UAT milestone invoice becomes payable thirty days after receipt of a signed acceptance certificate. The schedule contains no corresponding deemed-acceptance payment trigger.",
  ),
];

function clause(
  id: string,
  clauseId: string,
  sourceDocumentId: string,
  title: string,
  text: string,
): ClauseVersion {
  return {
    id,
    clauseId,
    sourceDocumentId,
    version: 1,
    title,
    text,
    digest: digest({ id, text }),
    selected: false,
  };
}

export const PILOT_CLAUSES: ClauseVersion[] = [
  clause(
    "clause-acceptance-v1",
    "acceptance-payment",
    "doc-msa-v12",
    "Acceptance, deemed acceptance and milestone payment",
    "Acceptance occurs on a signed certificate or by deemed acceptance under the Acceptance Schedule. Milestone payment follows acceptance subject to the Milestone-Payment Schedule.",
  ),
  clause(
    "clause-dependency-v1",
    "customer-dependencies",
    "doc-sow-v7",
    "Customer dependencies and delay attribution",
    "Supplier delay is excused to the extent caused by a late customer dependency, provided the supplier gives timely notice and demonstrates critical-path impact.",
  ),
  clause(
    "clause-change-v1",
    "change-control",
    "doc-change-v5",
    "Change control and out-of-scope work",
    "A request changes scope, fees or dates only through a written change order signed by both parties.",
  ),
];

type ScenarioSeed = Omit<ScenarioVersion, "materialityScore" | "rank" | "digest" | "approved">;

const scenarioSeeds: ScenarioSeed[] = [
  {
    id: "scenario-01-v1",
    scenarioId: "S01",
    version: 1,
    title: "Medium defects remain after UAT",
    facts: "UAT is complete. Two medium-severity defects remain. No acceptance certificate has been signed and five business days have elapsed.",
    question: "Is the deliverable accepted, and is the milestone invoice payable?",
    linkedClauseIds: ["clause-acceptance-v1"],
    materiality: { economicImpact: 5, interpretiveUncertainty: 5, operationalLikelihood: 4, downsideAsymmetry: 5, reconstructionDifficulty: 4 },
    expectedClassification: "DIVERGENT",
    reviewStatus: "pending_expert_review",
  },
  {
    id: "scenario-02-v1",
    scenarioId: "S02",
    version: 1,
    title: "Customer test environment arrives late",
    facts: "Northstar supplies the test environment ten working days late. Orbit gives notice the same day and demonstrates a seven-day critical-path effect.",
    question: "Does Orbit receive schedule relief for the demonstrated seven-day impact?",
    linkedClauseIds: ["clause-dependency-v1"],
    materiality: { economicImpact: 4, interpretiveUncertainty: 2, operationalLikelihood: 4, downsideAsymmetry: 4, reconstructionDifficulty: 3 },
    expectedClassification: "ALIGNED",
    reviewStatus: "pending_expert_review",
  },
  {
    id: "scenario-03-v1",
    scenarioId: "S03",
    version: 1,
    title: "API change requested in a workshop",
    facts: "Northstar requests a new API field during a design workshop. The request appears in agreed workshop notes, but no change order is signed.",
    question: "Must Orbit deliver the API change within the existing scope and price?",
    linkedClauseIds: ["clause-change-v1"],
    materiality: { economicImpact: 4, interpretiveUncertainty: 4, operationalLikelihood: 4, downsideAsymmetry: 3, reconstructionDifficulty: 4 },
    expectedClassification: "DRAFTING_ERROR",
    reviewStatus: "pending_expert_review",
  },
  {
    id: "scenario-04-v1",
    scenarioId: "S04",
    version: 1,
    title: "Identity provider fails during UAT",
    facts: "A third-party identity provider fails during UAT. The current evidence does not establish whether Northstar configuration or the provider service caused the failure.",
    question: "Which party bears the resulting delay?",
    linkedClauseIds: ["clause-dependency-v1"],
    materiality: { economicImpact: 4, interpretiveUncertainty: 4, operationalLikelihood: 2, downsideAsymmetry: 4, reconstructionDifficulty: 4 },
    expectedClassification: "INSUFFICIENT_INFORMATION",
    reviewStatus: "pending_expert_review",
  },
  {
    id: "scenario-05-v1",
    scenarioId: "S05",
    version: 1,
    title: "Minor reporting enhancement",
    facts: "A low-cost reporting enhancement is proposed after design sign-off. The parties intentionally leave prioritisation to the steering committee.",
    question: "Must the enhancement be delivered in the current release?",
    linkedClauseIds: ["clause-change-v1"],
    materiality: { economicImpact: 2, interpretiveUncertainty: 3, operationalLikelihood: 3, downsideAsymmetry: 2, reconstructionDifficulty: 3 },
    expectedClassification: "CONSCIOUSLY_OPEN",
    reviewStatus: "pending_expert_review",
  },
];

export function calculateMaterialityScore(scores: ScenarioSeed["materiality"]): number {
  return scores.economicImpact
    * scores.interpretiveUncertainty
    * scores.operationalLikelihood
    * scores.downsideAsymmetry
    * scores.reconstructionDifficulty;
}

export const PILOT_SCENARIOS: ScenarioVersion[] = scenarioSeeds
  .map((scenario) => ({ ...scenario, materialityScore: calculateMaterialityScore(scenario.materiality) }))
  .sort((left, right) => right.materialityScore - left.materialityScore || left.scenarioId.localeCompare(right.scenarioId))
  .map((scenario, index) => ({
    ...scenario,
    rank: index + 1,
    digest: digest({ ...scenario, rank: index + 1 }),
    approved: false,
  }));

export const PILOT_RESPONSES: Record<string, Record<"buyer" | "counterparty", string>> = {
  S01: {
    buyer: "The deliverable is deemed accepted after five business days because no Severity 1 defect was reported, so the milestone should be payable even without a signed certificate.",
    counterparty: "Without a signed acceptance certificate the milestone is not accepted for payment purposes, so the invoice is not yet payable.",
  },
  S02: {
    buyer: "Orbit receives seven days of schedule relief because notice and critical-path evidence were provided.",
    counterparty: "Orbit receives seven days of schedule relief because notice and critical-path evidence were provided.",
  },
  S03: {
    buyer: "The agreed workshop note puts the API change within the existing delivery commitment.",
    counterparty: "The API change is outside scope until both parties sign a written change order.",
  },
  S04: {
    buyer: "Responsibility cannot be allocated until the technical cause of the identity-provider failure is established.",
    counterparty: "Responsibility cannot be allocated until the technical cause of the identity-provider failure is established.",
  },
  S05: {
    buyer: "The steering committee may decide whether and when the minor enhancement is delivered.",
    counterparty: "The steering committee may decide whether and when the minor enhancement is delivered.",
  },
};

export const PILOT_NORMALISATIONS: Record<string, Record<"buyer" | "counterparty", { proposed: string; confirmed: string }>> = {
  S01: {
    buyer: {
      proposed: "Payment waits for a signed certificate.",
      confirmed: "Deemed acceptance has occurred and payment is due even without a signed certificate.",
    },
    counterparty: {
      proposed: "No signed certificate means no acceptance for payment and no payment yet.",
      confirmed: "No signed certificate means no acceptance for payment and no payment yet.",
    },
  },
  S02: {
    buyer: { proposed: "Seven days of evidenced delay relief applies.", confirmed: "Seven days of evidenced delay relief applies." },
    counterparty: { proposed: "Seven days of evidenced delay relief applies.", confirmed: "Seven days of evidenced delay relief applies." },
  },
  S03: {
    buyer: { proposed: "Workshop approval adds the API field to existing scope.", confirmed: "Workshop approval adds the API field to existing scope." },
    counterparty: { proposed: "A signed change order is required before the API field enters scope.", confirmed: "A signed change order is required before the API field enters scope." },
  },
  S04: {
    buyer: { proposed: "Causation evidence is missing, so responsibility is unresolved.", confirmed: "Causation evidence is missing, so responsibility is unresolved." },
    counterparty: { proposed: "Causation evidence is missing, so responsibility is unresolved.", confirmed: "Causation evidence is missing, so responsibility is unresolved." },
  },
  S05: {
    buyer: { proposed: "Delivery remains at steering-committee discretion.", confirmed: "Delivery remains at steering-committee discretion." },
    counterparty: { proposed: "Delivery remains at steering-committee discretion.", confirmed: "Delivery remains at steering-committee discretion." },
  },
};

export const PILOT_CLASSIFICATIONS: Record<string, ScenarioClassification> = Object.fromEntries(
  PILOT_SCENARIOS.map((scenario) => [scenario.scenarioId, scenario.expectedClassification]),
);

export const REVISION_FIXTURES = [
  {
    revisionNumber: 1,
    text: "Acceptance occurs five business days after UAT unless a Severity 1 defect remains. Severity 2 defects do not prevent deemed acceptance. The separate Milestone-Payment Schedule remains unchanged and still requires a signed certificate.",
    passed: false,
    outcome: "Acceptance converges, but payment remains divergent because the signed-certificate dependency was not changed.",
    unresolvedDependencyIds: ["doc-payment-v2"],
  },
  {
    revisionNumber: 2,
    text: "Acceptance occurs on a signed certificate or five business days after UAT unless a Severity 1 defect remains. Severity 2 defects do not prevent deemed acceptance. For the Milestone-Payment Schedule, deemed acceptance is equivalent to a signed certificate and starts the payment period.",
    passed: true,
    outcome: "Both parties now expect deemed acceptance and the same payment trigger; the focal outcome converges.",
    unresolvedDependencyIds: [],
  },
] as const;

const actorDefinitions: Array<{ role: keyof typeof PILOT_ACTOR_IDS; displayName: string }> = [
  { role: "buyer", displayName: "Northstar Buyer (synthetic)" },
  { role: "counterparty", displayName: "Orbit Supplier (synthetic)" },
  { role: "counsel", displayName: "Avery Counsel (synthetic)" },
  { role: "system", displayName: "Fixture Orchestrator" },
  { role: "reviewer", displayName: "Protocol Reviewer (synthetic)" },
];

export const PILOT_ACTORS: SyntheticActor[] = actorDefinitions.map(({ role, displayName }) => ({
  id: PILOT_ACTOR_IDS[role],
  tokenDigest: digest(PILOT_ACTOR_TOKENS[role]),
  displayName,
  role,
  synthetic: true,
}));

export const PILOT_PARTICIPANTS: Participant[] = [
  { id: "participant-buyer", actorId: PILOT_ACTOR_IDS.buyer, side: "buyer", participation: "pending", authorityConfirmed: false },
  { id: "participant-counterparty", actorId: PILOT_ACTOR_IDS.counterparty, side: "counterparty", participation: "pending", authorityConfirmed: false },
];

const allPartyCapabilities: AuthorityGrant["capability"][] = [
  "submit_response",
  "confirm_or_correct_normalisation",
  "authorise_reveal",
  "acknowledge_final_record",
];

export const PILOT_AUTHORITY_GRANTS: AuthorityGrant[] = [
  { id: "grant-initiate", actorId: PILOT_ACTOR_IDS.buyer, capability: "initiate_matter", active: true, scope: "this synthetic matter" },
  { id: "grant-payment", actorId: PILOT_ACTOR_IDS.system, capability: "confirm_test_payment", active: true, scope: "deterministic test adapter only" },
  { id: "grant-buyer-authority", actorId: PILOT_ACTOR_IDS.buyer, capability: "confirm_participation_authority", active: true, scope: "synthetic buyer participation" },
  { id: "grant-invitation", actorId: PILOT_ACTOR_IDS.buyer, capability: "accept_or_refuse_invitation", active: true, scope: "invite synthetic counterparty" },
  { id: "grant-accept", actorId: PILOT_ACTOR_IDS.counterparty, capability: "accept_or_refuse_invitation", active: true, scope: "synthetic participation decision" },
  { id: "grant-select", actorId: PILOT_ACTOR_IDS.counsel, capability: "select_clauses", active: true, scope: "three selected clauses" },
  { id: "grant-scenarios", actorId: PILOT_ACTOR_IDS.counsel, capability: "approve_scenarios", active: true, scope: "workflow approval; expert review remains pending" },
  { id: "grant-classification", actorId: PILOT_ACTOR_IDS.counsel, capability: "confirm_classifications", active: true, scope: "five synthetic classifications" },
  { id: "grant-draft", actorId: PILOT_ACTOR_IDS.counsel, capability: "draft_revision", active: true, scope: "acceptance and payment clauses" },
  { id: "grant-approve-revision", actorId: PILOT_ACTOR_IDS.counsel, capability: "approve_revision", active: true, scope: "passing revision only" },
  ...(["buyer", "counterparty"] as const).flatMap((role) =>
    allPartyCapabilities.map((capability) => ({
      id: `grant-${role}-${capability}`,
      actorId: PILOT_ACTOR_IDS[role],
      capability,
      active: true,
      scope: "own synthetic inputs and bilateral protocol",
    })),
  ),
];

export function createInitialPilotMatter(matterId: string): PilotMatter {
  return {
    id: matterId,
    title: "Northstar–Orbit ERP integration (synthetic)",
    status: "MATTER_CREATED",
    matterVersion: 0,
    synthetic: true,
    resettable: true,
    participationState: "pending",
    incidentState: "none",
    terminalState: "open",
    legalStatus: { legalEffect: "none", bindingStatus: "non_binding_synthetic_test", signatureMethod: "synthetic_test_only" },
    actors: structuredClone(PILOT_ACTORS),
    participants: structuredClone(PILOT_PARTICIPANTS),
    authorityGrants: structuredClone(PILOT_AUTHORITY_GRANTS),
    documents: structuredClone(PILOT_DOCUMENTS),
    clauses: structuredClone(PILOT_CLAUSES),
    scenarios: structuredClone(PILOT_SCENARIOS),
    dependencies: [],
    responses: [],
    normalisationProposals: [],
    confirmedNormalisations: [],
    revealAuthorisations: [],
    comparisonProposals: [],
    classifications: [],
    revisions: [],
    retests: [],
    acknowledgments: [],
    executionEnvelopes: [],
    invalidations: [],
    guardOutcomes: [],
    replayDigest: digest([]),
  };
}

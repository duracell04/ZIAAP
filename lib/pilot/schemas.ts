import { z } from "zod";

export const pilotMatterStatuses = [
  "MATTER_CREATED",
  "PAYMENT_CONFIRMED",
  "BUYER_AUTHORITY_CONFIRMED",
  "COUNTERPARTY_INVITED",
  "BILATERAL_PARTICIPATION_CONFIRMED",
  "DOCUMENT_VERSION_LOCKED",
  "CLAUSES_SELECTED",
  "SCENARIOS_APPROVED",
  "RESPONSES_SEALED",
  "NORMALISATIONS_CONFIRMED",
  "REVEAL_AUTHORISED",
  "SYMMETRIC_REVEAL",
  "DIVERGENCES_CLASSIFIED",
  "REVISION_DRAFTED",
  "REVISION_RETESTED",
  "ACKNOWLEDGMENT_SIGNED",
  "MATTER_CLOSED",
  "INVITATION_REFUSED",
  "MATTER_WITHDRAWN",
  "INCIDENT_HOLD",
] as const;

export const pilotMatterStatusSchema = z.enum(pilotMatterStatuses);
export type PilotMatterStatus = z.infer<typeof pilotMatterStatusSchema>;

export const legalStatusSchema = z.object({
  legalEffect: z.literal("none"),
  bindingStatus: z.literal("non_binding_synthetic_test"),
  signatureMethod: z.literal("synthetic_test_only"),
});
export type LegalStatus = z.infer<typeof legalStatusSchema>;

export const actorRoleSchema = z.enum(["buyer", "counterparty", "counsel", "system", "reviewer"]);
export const syntheticActorSchema = z.object({
  id: z.string().min(1),
  tokenDigest: z.string().min(1),
  displayName: z.string().min(1),
  role: actorRoleSchema,
  synthetic: z.literal(true),
});
export type SyntheticActor = z.infer<typeof syntheticActorSchema>;

export const participantSchema = z.object({
  id: z.string().min(1),
  actorId: z.string().min(1),
  side: z.enum(["buyer", "counterparty"]),
  participation: z.enum(["pending", "accepted", "refused", "withdrawn"]),
  authorityConfirmed: z.boolean(),
});
export type Participant = z.infer<typeof participantSchema>;

export const authorityCapabilitySchema = z.enum([
  "initiate_matter",
  "confirm_test_payment",
  "confirm_participation_authority",
  "accept_or_refuse_invitation",
  "select_clauses",
  "approve_scenarios",
  "submit_response",
  "confirm_or_correct_normalisation",
  "authorise_reveal",
  "confirm_classifications",
  "draft_revision",
  "approve_revision",
  "acknowledge_final_record",
]);
export type AuthorityCapability = z.infer<typeof authorityCapabilitySchema>;

export const authorityGrantSchema = z.object({
  id: z.string().min(1),
  actorId: z.string().min(1),
  capability: authorityCapabilitySchema,
  active: z.boolean(),
  scope: z.string().min(1),
});
export type AuthorityGrant = z.infer<typeof authorityGrantSchema>;

export const documentVersionSchema = z.object({
  id: z.string().min(1),
  documentType: z.enum(["MSA", "SOW", "ACCEPTANCE_SCHEDULE", "RESPONSIBILITY_MATRIX", "CHANGE_CONTROL_SCHEDULE", "MILESTONE_PAYMENT_SCHEDULE"]),
  title: z.string().min(1),
  version: z.number().int().positive(),
  text: z.string().min(1),
  digest: z.string().min(1),
  immutable: z.literal(true),
  synthetic: z.literal(true),
  precedenceRank: z.number().int().positive(),
});
export type DocumentVersion = z.infer<typeof documentVersionSchema>;

export const clauseVersionSchema = z.object({
  id: z.string().min(1),
  clauseId: z.string().min(1),
  sourceDocumentId: z.string().min(1),
  version: z.number().int().positive(),
  title: z.string().min(1),
  text: z.string().min(1),
  digest: z.string().min(1),
  sourceClauseVersionId: z.string().optional(),
  selected: z.boolean(),
});
export type ClauseVersion = z.infer<typeof clauseVersionSchema>;

export const materialityScoresSchema = z.object({
  economicImpact: z.number().int().min(1).max(5),
  interpretiveUncertainty: z.number().int().min(1).max(5),
  operationalLikelihood: z.number().int().min(1).max(5),
  downsideAsymmetry: z.number().int().min(1).max(5),
  reconstructionDifficulty: z.number().int().min(1).max(5),
});

export const classificationSchema = z.enum([
  "ALIGNED",
  "DIVERGENT",
  "CONSCIOUSLY_OPEN",
  "INSUFFICIENT_INFORMATION",
  "DRAFTING_ERROR",
]);
export type ScenarioClassification = z.infer<typeof classificationSchema>;

export const scenarioVersionSchema = z.object({
  id: z.string().min(1),
  scenarioId: z.string().min(1),
  version: z.number().int().positive(),
  title: z.string().min(1),
  facts: z.string().min(1),
  question: z.string().min(1),
  linkedClauseIds: z.array(z.string().min(1)).min(1),
  materiality: materialityScoresSchema,
  materialityScore: z.number().int().positive(),
  rank: z.number().int().positive(),
  expectedClassification: classificationSchema,
  reviewStatus: z.literal("pending_expert_review"),
  digest: z.string().min(1),
  approved: z.boolean(),
});
export type ScenarioVersion = z.infer<typeof scenarioVersionSchema>;

export const dependencyEdgeSchema = z.object({
  id: z.string().min(1),
  fromId: z.string().min(1),
  toId: z.string().min(1),
  kind: z.enum(["document_contains_clause", "clause_tests_scenario", "scenario_has_response", "response_has_normalisation", "normalisation_compared", "clause_has_revision", "revision_has_retest", "record_includes_artifact"]),
  active: z.boolean(),
});
export type DependencyEdge = z.infer<typeof dependencyEdgeSchema>;

export const sealedResponseSchema = z.object({
  id: z.string().min(1),
  scenarioVersionId: z.string().min(1),
  actorId: z.string().min(1),
  originalResponse: z.string().min(1),
  originalDigest: z.string().min(1),
  sealedDigest: z.string().min(1),
  sealedAt: z.string().datetime(),
  access: z.literal("party_private_until_symmetric_reveal"),
});
export type SealedResponse = z.infer<typeof sealedResponseSchema>;

export const modelExecutionEnvelopeSchema = z.object({
  id: z.string().min(1),
  adapter: z.string().min(1),
  provider: z.string().min(1),
  modelSnapshot: z.string().min(1),
  promptVersion: z.string().min(1),
  schemaVersion: z.string().min(1),
  parameters: z.record(z.string(), z.unknown()),
  inputDigests: z.array(z.string().min(1)),
  outputDigest: z.string().min(1),
  purpose: z.enum(["scenario_proposal", "materiality_suggestion", "response_normalisation", "semantic_comparison", "dependency_challenge", "drafting_suggestion"]),
  dataBoundary: z.literal("synthetic_only"),
  trainingUsePolicy: z.literal("prohibited"),
  startedAt: z.string().datetime(),
  completedAt: z.string().datetime(),
  executionStatus: z.enum(["fixture_verified", "executed_unverified", "mock_contract_only", "failed_closed"]),
});
export type ExecutionEnvelope = z.infer<typeof modelExecutionEnvelopeSchema>;

export const normalisationProposalSchema = z.object({
  id: z.string().min(1),
  responseId: z.string().min(1),
  proposedMeaning: z.string().min(1),
  proposalDigest: z.string().min(1),
  executionEnvelopeId: z.string().min(1),
});
export type NormalisationProposal = z.infer<typeof normalisationProposalSchema>;

export const confirmedNormalisationSchema = z.object({
  id: z.string().min(1),
  proposalId: z.string().min(1),
  responseId: z.string().min(1),
  actorId: z.string().min(1),
  confirmedMeaning: z.string().min(1),
  confirmedDigest: z.string().min(1),
  correction: z.boolean(),
  confirmedAt: z.string().datetime(),
});
export type ConfirmedNormalisation = z.infer<typeof confirmedNormalisationSchema>;

export const comparisonProposalSchema = z.object({
  id: z.string().min(1),
  scenarioVersionId: z.string().min(1),
  confirmedNormalisationIds: z.tuple([z.string().min(1), z.string().min(1)]),
  proposedClassification: classificationSchema,
  rationale: z.string().min(1),
  executionEnvelopeId: z.string().min(1),
  digest: z.string().min(1),
});
export type ComparisonProposal = z.infer<typeof comparisonProposalSchema>;

export const confirmedClassificationSchema = z.object({
  id: z.string().min(1),
  comparisonProposalId: z.string().min(1),
  scenarioVersionId: z.string().min(1),
  classification: classificationSchema,
  confirmedByActorIds: z.array(z.string().min(1)).min(1),
  confirmedAt: z.string().datetime(),
});
export type ConfirmedClassification = z.infer<typeof confirmedClassificationSchema>;

export const clauseRevisionSchema = z.object({
  id: z.string().min(1),
  sourceClauseVersionIds: z.array(z.string().min(1)).min(1),
  revisionNumber: z.number().int().positive(),
  text: z.string().min(1),
  digest: z.string().min(1),
  draftedByActorId: z.string().min(1),
  counselApproved: z.boolean(),
  createdAt: z.string().datetime(),
});
export type ClauseRevision = z.infer<typeof clauseRevisionSchema>;

export const retestResultSchema = z.object({
  id: z.string().min(1),
  revisionId: z.string().min(1),
  scenarioVersionIds: z.array(z.string().min(1)).min(1),
  passed: z.boolean(),
  outcome: z.string().min(1),
  unresolvedDependencyIds: z.array(z.string().min(1)),
  digest: z.string().min(1),
  createdAt: z.string().datetime(),
});
export type RetestResult = z.infer<typeof retestResultSchema>;

export const acknowledgmentSchema = z.object({
  id: z.string().min(1),
  actorId: z.string().min(1),
  finalRecordDigest: z.string().min(1),
  signature: z.string().min(1),
  signatureMethod: z.literal("synthetic_test_only"),
  legalEffect: z.literal("none"),
  signedAt: z.string().datetime(),
});
export type Acknowledgment = z.infer<typeof acknowledgmentSchema>;

export const invalidationSchema = z.object({
  id: z.string().min(1),
  upstreamId: z.string().min(1),
  invalidatedIds: z.array(z.string().min(1)),
  reason: z.string().min(1),
  createdAt: z.string().datetime(),
});

export const guardOutcomeSchema = z.object({
  commandId: z.string().min(1),
  allowed: z.boolean(),
  code: z.string().min(1),
  message: z.string().min(1),
  checkedAt: z.string().datetime(),
});
export type GuardOutcome = z.infer<typeof guardOutcomeSchema>;

export const eventEnvelopeSchema = z.object({
  eventId: z.string().min(1),
  matterId: z.string().min(1),
  matterVersion: z.number().int().positive(),
  kind: z.string().min(1),
  actorId: z.string().min(1),
  occurredAt: z.string().datetime(),
  commandId: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
  previousEventDigest: z.string(),
  eventDigest: z.string().min(1),
});
export type EventEnvelope = z.infer<typeof eventEnvelopeSchema>;

export const participationStateSchema = z.enum(["pending", "bilateral", "refused", "withdrawn"]);
export const incidentStateSchema = z.enum(["none", "open", "resolved", "hold"]);
export const terminalStateSchema = z.enum(["open", "closed", "refused", "withdrawn", "incident_hold"]);

export const pilotMatterSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  status: pilotMatterStatusSchema,
  matterVersion: z.number().int().nonnegative(),
  synthetic: z.literal(true),
  resettable: z.literal(true),
  participationState: participationStateSchema,
  incidentState: incidentStateSchema,
  terminalState: terminalStateSchema,
  legalStatus: legalStatusSchema,
  actors: z.array(syntheticActorSchema),
  participants: z.array(participantSchema),
  authorityGrants: z.array(authorityGrantSchema),
  documents: z.array(documentVersionSchema),
  clauses: z.array(clauseVersionSchema),
  scenarios: z.array(scenarioVersionSchema),
  dependencies: z.array(dependencyEdgeSchema),
  responses: z.array(sealedResponseSchema),
  normalisationProposals: z.array(normalisationProposalSchema),
  confirmedNormalisations: z.array(confirmedNormalisationSchema),
  revealAuthorisations: z.array(z.string().min(1)),
  sharedReleaseId: z.string().optional(),
  comparisonProposals: z.array(comparisonProposalSchema),
  classifications: z.array(confirmedClassificationSchema),
  revisions: z.array(clauseRevisionSchema),
  retests: z.array(retestResultSchema),
  acknowledgments: z.array(acknowledgmentSchema),
  executionEnvelopes: z.array(modelExecutionEnvelopeSchema),
  invalidations: z.array(invalidationSchema),
  guardOutcomes: z.array(guardOutcomeSchema),
  finalRecordDigest: z.string().optional(),
  replayDigest: z.string().min(1),
});
export type PilotMatter = z.infer<typeof pilotMatterSchema>;

export const commandKinds = [
  "CONFIRM_PAYMENT",
  "CONFIRM_BUYER_AUTHORITY",
  "INVITE_COUNTERPARTY",
  "ACCEPT_INVITATION",
  "REFUSE_INVITATION",
  "WITHDRAW",
  "LOCK_DOCUMENT_VERSION",
  "SELECT_CLAUSES",
  "APPROVE_SCENARIOS",
  "SUBMIT_RESPONSE",
  "PROPOSE_NORMALISATION",
  "CONFIRM_NORMALISATION",
  "AUTHORISE_REVEAL",
  "CREATE_SYMMETRIC_REVEAL",
  "PROPOSE_COMPARISON",
  "CONFIRM_CLASSIFICATIONS",
  "DRAFT_REVISION",
  "RETEST_REVISION",
  "APPROVE_REVISION",
  "ACKNOWLEDGE_RECORD",
  "CLOSE_MATTER",
  "REPLACE_DOCUMENT_VERSION",
  "REPLACE_SCENARIO_VERSION",
] as const;
export const commandKindSchema = z.enum(commandKinds);
export type CommandKind = z.infer<typeof commandKindSchema>;

export const commandEnvelopeSchema = z.object({
  commandId: z.string().min(1),
  expectedMatterVersion: z.number().int().nonnegative(),
  actorToken: z.string().min(1),
  kind: commandKindSchema,
  payload: z.record(z.string(), z.unknown()).default({}),
});
export type CommandEnvelope = z.infer<typeof commandEnvelopeSchema>;

export const transitionFailureCodes = [
  "UNAUTHORISED_ACTOR",
  "OUT_OF_ORDER_COMMAND",
  "STALE_MATTER_VERSION",
  "STALE_DEPENDENCY",
  "MISSING_CONFIRMATION",
  "INCOMPLETE_BILATERAL_REVEAL",
  "SEALED_CONTENT_DIGEST_MISMATCH",
  "UNCONFIRMED_NORMALISATION",
  "FORBIDDEN_LEGAL_EFFECT",
  "TERMINAL_MATTER",
  "INVALID_COMMAND",
] as const;
export const transitionFailureCodeSchema = z.enum(transitionFailureCodes);
export type TransitionFailureCode = z.infer<typeof transitionFailureCodeSchema>;

export const actorMatterProjectionSchema = z.object({
  matterId: z.string().min(1),
  matterVersion: z.number().int().nonnegative(),
  status: pilotMatterStatusSchema,
  title: z.string().min(1),
  synthetic: z.literal(true),
  legalStatus: legalStatusSchema,
  viewerRole: actorRoleSchema,
  documents: z.array(documentVersionSchema.omit({ text: true })),
  clauses: z.array(clauseVersionSchema),
  scenarios: z.array(scenarioVersionSchema),
  responseStatuses: z.array(z.object({ responseId: z.string(), scenarioVersionId: z.string(), actorId: z.string(), digest: z.string(), sealed: z.literal(true) })),
  ownResponses: z.array(sealedResponseSchema),
  sharedResponses: z.array(sealedResponseSchema),
  confirmedNormalisations: z.array(confirmedNormalisationSchema),
  classifications: z.array(confirmedClassificationSchema),
  revisions: z.array(clauseRevisionSchema),
  retests: z.array(retestResultSchema),
  acknowledgments: z.array(acknowledgmentSchema),
  canReveal: z.boolean(),
  finalRecordDigest: z.string().optional(),
});
export type ActorMatterProjection = z.infer<typeof actorMatterProjectionSchema>;

export type CommandSuccess = {
  ok: true;
  matterVersion: number;
  status: PilotMatterStatus;
  projection: ActorMatterProjection;
  emittedEventIds: string[];
};

export type CommandFailure = {
  ok: false;
  matterVersion: number;
  code: TransitionFailureCode;
  message: string;
};

export type CommandResult = CommandSuccess | CommandFailure;

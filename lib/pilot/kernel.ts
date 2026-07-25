import { digest } from "@/lib/pilot/digest";
import {
  PILOT_ACTOR_IDS,
  REVISION_FIXTURES,
} from "@/lib/pilot/fixture";
import type { PilotModelAdapter } from "@/lib/pilot/model";
import { projectMatterForActor } from "@/lib/pilot/projection";
import {
  commandEnvelopeSchema,
  pilotMatterSchema,
  type AuthorityCapability,
  type CommandEnvelope,
  type CommandFailure,
  type CommandResult,
  type EventEnvelope,
  type GuardOutcome,
  type PilotMatter,
  type PilotMatterStatus,
  type SyntheticActor,
  type TransitionFailureCode,
} from "@/lib/pilot/schemas";

export interface PilotClock { now(): string }
export interface PilotIdGenerator { next(prefix: string): string }
export interface TestPaymentAdapter { confirm(reference: string): { confirmed: true; adapter: "deterministic_test_payment" } }
export interface TestInvitationAdapter { send(actorId: string): { sent: true; adapter: "deterministic_test_invitation" } }
export interface TestSignatureAdapter { sign(actorId: string, recordDigest: string): { signature: string; method: "synthetic_test_only" } }

export type PilotDependencies = {
  clock: PilotClock;
  ids: PilotIdGenerator;
  model: PilotModelAdapter;
  payment: TestPaymentAdapter;
  invitation: TestInvitationAdapter;
  signature: TestSignatureAdapter;
};

type Failure = { code: TransitionFailureCode; message: string };
type AppliedCommand = { next: PilotMatter; kind: string } | Failure;

function fail(code: TransitionFailureCode, message: string): Failure { return { code, message }; }
function isFailure(value: AppliedCommand): value is Failure { return "code" in value; }
function payloadString(command: CommandEnvelope, key: string): string | undefined {
  const value = command.payload[key];
  return typeof value === "string" ? value : undefined;
}
function payloadNumber(command: CommandEnvelope, key: string): number | undefined {
  const value = command.payload[key];
  return typeof value === "number" ? value : undefined;
}

function hasCapability(matter: PilotMatter, actor: SyntheticActor, capability: AuthorityCapability): boolean {
  return matter.authorityGrants.some((grant) => grant.actorId === actor.id && grant.capability === capability && grant.active);
}

function requireStatus(matter: PilotMatter, allowed: PilotMatterStatus[]): Failure | undefined {
  if (!allowed.includes(matter.status)) {
    return fail("OUT_OF_ORDER_COMMAND", `Command is not permitted from ${matter.status}. Expected ${allowed.join(" or ")}.`);
  }
}

function containsForbiddenLegalEffect(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(containsForbiddenLegalEffect);
  return Object.entries(value as Record<string, unknown>).some(([key, entry]) =>
    (key === "legalEffect" && entry !== "none") || containsForbiddenLegalEffect(entry),
  );
}

function clone(matter: PilotMatter): PilotMatter { return structuredClone(matter); }

function setStatus(next: PilotMatter, status: PilotMatterStatus): PilotMatter {
  next.status = status;
  return next;
}

function activeScenario(matter: PilotMatter, scenarioId: string) {
  return matter.scenarios
    .filter((scenario) => scenario.scenarioId === scenarioId)
    .sort((left, right) => right.version - left.version)[0];
}

function actorSide(actor: SyntheticActor): "buyer" | "counterparty" | undefined {
  return actor.role === "buyer" || actor.role === "counterparty" ? actor.role : undefined;
}

async function applyCommand(
  matter: PilotMatter,
  actor: SyntheticActor,
  command: CommandEnvelope,
  dependencies: PilotDependencies,
): Promise<AppliedCommand> {
  if (containsForbiddenLegalEffect(command.payload)) return fail("FORBIDDEN_LEGAL_EFFECT", "Runtime legalEffect is fixed to none.");

  const now = dependencies.clock.now();
  const next = clone(matter);
  const requireCapability = (capability: AuthorityCapability): Failure | undefined =>
    hasCapability(matter, actor, capability) ? undefined : fail("UNAUTHORISED_ACTOR", `${actor.role} lacks ${capability}.`);

  switch (command.kind) {
    case "CONFIRM_PAYMENT": {
      const statusFailure = requireStatus(matter, ["MATTER_CREATED"]);
      const authorityFailure = requireCapability("confirm_test_payment");
      if (statusFailure || authorityFailure) return statusFailure ?? authorityFailure!;
      dependencies.payment.confirm(payloadString(command, "reference") ?? "pilot-test-payment");
      return { next: setStatus(next, "PAYMENT_CONFIRMED"), kind: "PAYMENT_CONFIRMED" };
    }
    case "CONFIRM_BUYER_AUTHORITY": {
      const statusFailure = requireStatus(matter, ["PAYMENT_CONFIRMED"]);
      const authorityFailure = requireCapability("confirm_participation_authority");
      if (statusFailure || authorityFailure || actor.role !== "buyer") return statusFailure ?? authorityFailure ?? fail("UNAUTHORISED_ACTOR", "Only the buyer may confirm buyer authority.");
      next.participants = next.participants.map((participant) => participant.side === "buyer"
        ? { ...participant, authorityConfirmed: true, participation: "accepted" }
        : participant);
      return { next: setStatus(next, "BUYER_AUTHORITY_CONFIRMED"), kind: "BUYER_AUTHORITY_CONFIRMED" };
    }
    case "INVITE_COUNTERPARTY": {
      const statusFailure = requireStatus(matter, ["BUYER_AUTHORITY_CONFIRMED"]);
      const authorityFailure = requireCapability("accept_or_refuse_invitation");
      if (statusFailure || authorityFailure || actor.role !== "buyer") return statusFailure ?? authorityFailure ?? fail("UNAUTHORISED_ACTOR", "Only the buyer may initiate the invitation.");
      dependencies.invitation.send(PILOT_ACTOR_IDS.counterparty);
      return { next: setStatus(next, "COUNTERPARTY_INVITED"), kind: "COUNTERPARTY_INVITED" };
    }
    case "ACCEPT_INVITATION": {
      const statusFailure = requireStatus(matter, ["COUNTERPARTY_INVITED"]);
      const authorityFailure = requireCapability("accept_or_refuse_invitation");
      if (statusFailure || authorityFailure || actor.role !== "counterparty") return statusFailure ?? authorityFailure ?? fail("UNAUTHORISED_ACTOR", "Only the invited counterparty may accept.");
      next.participants = next.participants.map((participant) => participant.side === "counterparty"
        ? { ...participant, authorityConfirmed: true, participation: "accepted" }
        : participant);
      next.participationState = "bilateral";
      return { next: setStatus(next, "BILATERAL_PARTICIPATION_CONFIRMED"), kind: "BILATERAL_PARTICIPATION_CONFIRMED" };
    }
    case "REFUSE_INVITATION": {
      const statusFailure = requireStatus(matter, ["COUNTERPARTY_INVITED"]);
      const authorityFailure = requireCapability("accept_or_refuse_invitation");
      if (statusFailure || authorityFailure || actor.role !== "counterparty") return statusFailure ?? authorityFailure ?? fail("UNAUTHORISED_ACTOR", "Only the invited counterparty may refuse.");
      next.participationState = "refused";
      next.terminalState = "refused";
      next.participants = next.participants.map((participant) => participant.side === "counterparty" ? { ...participant, participation: "refused" } : participant);
      return { next: setStatus(next, "INVITATION_REFUSED"), kind: "INVITATION_REFUSED" };
    }
    case "WITHDRAW": {
      if (matter.sharedReleaseId) return fail("OUT_OF_ORDER_COMMAND", "Withdrawal after reveal requires incident handling and cannot silently revoke the shared record.");
      if (!actorSide(actor)) return fail("UNAUTHORISED_ACTOR", "Only a participating party may withdraw.");
      next.participationState = "withdrawn";
      next.terminalState = "withdrawn";
      next.participants = next.participants.map((participant) => participant.actorId === actor.id ? { ...participant, participation: "withdrawn" } : participant);
      return { next: setStatus(next, "MATTER_WITHDRAWN"), kind: "MATTER_WITHDRAWN" };
    }
    case "LOCK_DOCUMENT_VERSION": {
      const statusFailure = requireStatus(matter, ["BILATERAL_PARTICIPATION_CONFIRMED"]);
      if (statusFailure || actor.role !== "system") return statusFailure ?? fail("UNAUTHORISED_ACTOR", "Only the protocol service may lock the seeded document graph.");
      return { next: setStatus(next, "DOCUMENT_VERSION_LOCKED"), kind: "DOCUMENT_VERSION_LOCKED" };
    }
    case "SELECT_CLAUSES": {
      const statusFailure = requireStatus(matter, ["DOCUMENT_VERSION_LOCKED"]);
      const authorityFailure = requireCapability("select_clauses");
      if (statusFailure || authorityFailure) return statusFailure ?? authorityFailure!;
      next.clauses = next.clauses.map((clause) => ({ ...clause, selected: true }));
      next.dependencies.push(...next.clauses.map((clause) => ({
        id: dependencies.ids.next("dependency"), fromId: clause.sourceDocumentId, toId: clause.id,
        kind: "document_contains_clause" as const, active: true,
      })));
      return { next: setStatus(next, "CLAUSES_SELECTED"), kind: "CLAUSES_SELECTED" };
    }
    case "APPROVE_SCENARIOS": {
      const statusFailure = requireStatus(matter, ["CLAUSES_SELECTED"]);
      const authorityFailure = requireCapability("approve_scenarios");
      if (statusFailure || authorityFailure) return statusFailure ?? authorityFailure!;
      next.scenarios = next.scenarios.map((scenario) => ({ ...scenario, approved: true }));
      next.dependencies.push(...next.scenarios.flatMap((scenario) => scenario.linkedClauseIds.map((clauseId) => ({
        id: dependencies.ids.next("dependency"), fromId: clauseId, toId: scenario.id,
        kind: "clause_tests_scenario" as const, active: true,
      }))));
      return { next: setStatus(next, "SCENARIOS_APPROVED"), kind: "SCENARIOS_APPROVED" };
    }
    case "SUBMIT_RESPONSE": {
      const statusFailure = requireStatus(matter, ["SCENARIOS_APPROVED"]);
      const authorityFailure = requireCapability("submit_response");
      const side = actorSide(actor);
      if (statusFailure || authorityFailure || !side) return statusFailure ?? authorityFailure ?? fail("UNAUTHORISED_ACTOR", "Only a participating party may submit a response.");
      const scenarioVersionId = payloadString(command, "scenarioVersionId");
      const originalResponse = payloadString(command, "originalResponse");
      const scenario = next.scenarios.find((candidate) => candidate.id === scenarioVersionId && candidate.approved);
      if (!scenario || activeScenario(next, scenario?.scenarioId ?? "")?.id !== scenarioVersionId) return fail("STALE_DEPENDENCY", "Response references a stale or unapproved scenario version.");
      if (!originalResponse) return fail("INVALID_COMMAND", "originalResponse is required.");
      if (next.responses.some((response) => response.scenarioVersionId === scenarioVersionId && response.actorId === actor.id)) return fail("INVALID_COMMAND", "A sealed response already exists for this actor and scenario.");
      const originalDigest = digest(originalResponse);
      const responseId = dependencies.ids.next("response");
      next.responses.push({
        id: responseId, scenarioVersionId, actorId: actor.id, originalResponse, originalDigest,
        sealedDigest: digest({ responseId, scenarioVersionId, actorId: actor.id, originalDigest }),
        sealedAt: now, access: "party_private_until_symmetric_reveal",
      });
      next.dependencies.push({ id: dependencies.ids.next("dependency"), fromId: scenarioVersionId, toId: responseId, kind: "scenario_has_response", active: true });
      if (next.responses.length === next.scenarios.length * 2) setStatus(next, "RESPONSES_SEALED");
      return { next, kind: "RESPONSE_SEALED" };
    }
    case "PROPOSE_NORMALISATION": {
      const statusFailure = requireStatus(matter, ["RESPONSES_SEALED"]);
      if (statusFailure || actor.role !== "system") return statusFailure ?? fail("UNAUTHORISED_ACTOR", "Only the model service may propose a normalisation.");
      const responseId = payloadString(command, "responseId");
      const sealedDigest = payloadString(command, "sealedDigest");
      const response = next.responses.find((candidate) => candidate.id === responseId);
      if (!response) return fail("STALE_DEPENDENCY", "Response is missing or stale.");
      if (response.sealedDigest !== sealedDigest || response.originalDigest !== digest(response.originalResponse)) return fail("SEALED_CONTENT_DIGEST_MISMATCH", "The sealed response digest does not match its original content.");
      if (next.normalisationProposals.some((proposal) => proposal.responseId === response.id)) return fail("INVALID_COMMAND", "A proposal already exists for this response.");
      const scenario = next.scenarios.find((candidate) => candidate.id === response.scenarioVersionId)!;
      const responseActor = next.actors.find((candidate) => candidate.id === response.actorId)!;
      const side = actorSide(responseActor)!;
      const result = await dependencies.model.normaliseResponse(
        { scenarioId: scenario.scenarioId, side, response: response.originalResponse },
        { executionId: dependencies.ids.next("execution"), now, inputDigests: [response.originalDigest, scenario.digest] },
      );
      next.executionEnvelopes.push(result.envelope);
      const proposalId = dependencies.ids.next("normalisation-proposal");
      next.normalisationProposals.push({
        id: proposalId, responseId: response.id, proposedMeaning: result.value.meaning,
        proposalDigest: digest(result.value.meaning), executionEnvelopeId: result.envelope.id,
      });
      next.dependencies.push({ id: dependencies.ids.next("dependency"), fromId: response.id, toId: proposalId, kind: "response_has_normalisation", active: true });
      return { next, kind: "NORMALISATION_PROPOSED" };
    }
    case "CONFIRM_NORMALISATION": {
      const statusFailure = requireStatus(matter, ["RESPONSES_SEALED"]);
      const authorityFailure = requireCapability("confirm_or_correct_normalisation");
      if (statusFailure || authorityFailure || !actorSide(actor)) return statusFailure ?? authorityFailure ?? fail("UNAUTHORISED_ACTOR", "Only a party may confirm its normalisation.");
      const proposalId = payloadString(command, "proposalId");
      const confirmedMeaning = payloadString(command, "confirmedMeaning");
      const sealedDigest = payloadString(command, "sealedDigest");
      const proposal = next.normalisationProposals.find((candidate) => candidate.id === proposalId);
      const response = next.responses.find((candidate) => candidate.id === proposal?.responseId);
      if (!proposal || !response) return fail("STALE_DEPENDENCY", "Normalisation proposal or source response is stale.");
      if (response.actorId !== actor.id) return fail("UNAUTHORISED_ACTOR", "A party may confirm only its own representation.");
      if (response.sealedDigest !== sealedDigest || response.originalDigest !== digest(response.originalResponse)) return fail("SEALED_CONTENT_DIGEST_MISMATCH", "The sealed content changed before confirmation.");
      if (!confirmedMeaning) return fail("MISSING_CONFIRMATION", "confirmedMeaning is required.");
      if (next.confirmedNormalisations.some((confirmation) => confirmation.proposalId === proposal.id)) return fail("INVALID_COMMAND", "This proposal is already confirmed.");
      const confirmedId = dependencies.ids.next("confirmed-normalisation");
      next.confirmedNormalisations.push({
        id: confirmedId, proposalId: proposal.id, responseId: response.id, actorId: actor.id,
        confirmedMeaning, confirmedDigest: digest(confirmedMeaning),
        correction: confirmedMeaning !== proposal.proposedMeaning, confirmedAt: now,
      });
      if (next.confirmedNormalisations.length === next.responses.length) setStatus(next, "NORMALISATIONS_CONFIRMED");
      return { next, kind: "NORMALISATION_CONFIRMED" };
    }
    case "AUTHORISE_REVEAL": {
      const statusFailure = requireStatus(matter, ["NORMALISATIONS_CONFIRMED"]);
      const authorityFailure = requireCapability("authorise_reveal");
      if (statusFailure || authorityFailure || !actorSide(actor)) return statusFailure ?? authorityFailure ?? fail("UNAUTHORISED_ACTOR", "Only a participating party may authorise reveal.");
      if (!next.revealAuthorisations.includes(actor.id)) next.revealAuthorisations.push(actor.id);
      if (next.revealAuthorisations.length === 2) setStatus(next, "REVEAL_AUTHORISED");
      return { next, kind: "REVEAL_AUTHORISED_BY_PARTY" };
    }
    case "CREATE_SYMMETRIC_REVEAL": {
      const statusFailure = requireStatus(matter, ["NORMALISATIONS_CONFIRMED", "REVEAL_AUTHORISED"]);
      if (statusFailure || actor.role !== "system") return statusFailure ?? fail("UNAUTHORISED_ACTOR", "Only the protocol service creates the shared release.");
      if (new Set(next.revealAuthorisations).size !== 2) return fail("INCOMPLETE_BILATERAL_REVEAL", "Both parties must authorise the same reveal.");
      if (next.confirmedNormalisations.length !== next.responses.length) return fail("UNCONFIRMED_NORMALISATION", "Every response must have a confirmed representation before reveal.");
      next.sharedReleaseId = dependencies.ids.next("shared-release");
      return { next: setStatus(next, "SYMMETRIC_REVEAL"), kind: "SYMMETRIC_REVEAL_CREATED" };
    }
    case "PROPOSE_COMPARISON": {
      const statusFailure = requireStatus(matter, ["SYMMETRIC_REVEAL"]);
      if (statusFailure || actor.role !== "system") return statusFailure ?? fail("UNAUTHORISED_ACTOR", "Only the comparison service may propose a comparison.");
      const scenarioVersionId = payloadString(command, "scenarioVersionId");
      const scenario = next.scenarios.find((candidate) => candidate.id === scenarioVersionId);
      if (!scenario || activeScenario(next, scenario.scenarioId)?.id !== scenario.id) return fail("STALE_DEPENDENCY", "Comparison references a stale scenario.");
      const scenarioResponses = next.responses.filter((response) => response.scenarioVersionId === scenario.id);
      const normalisations = scenarioResponses.map((response) => next.confirmedNormalisations.find((normalisation) => normalisation.responseId === response.id)).filter(Boolean);
      if (normalisations.length !== 2) return fail("UNCONFIRMED_NORMALISATION", "Comparison requires two confirmed normalisations.");
      const ordered = normalisations.sort((left, right) => left!.actorId.localeCompare(right!.actorId)) as [NonNullable<(typeof normalisations)[number]>, NonNullable<(typeof normalisations)[number]>];
      const result = await dependencies.model.compareSemantics(
        { scenarioId: scenario.scenarioId, meanings: [ordered[0].confirmedMeaning, ordered[1].confirmedMeaning] },
        { executionId: dependencies.ids.next("execution"), now, inputDigests: ordered.map((entry) => entry.confirmedDigest) },
      );
      next.executionEnvelopes.push(result.envelope);
      const comparisonId = dependencies.ids.next("comparison");
      next.comparisonProposals.push({
        id: comparisonId, scenarioVersionId: scenario.id,
        confirmedNormalisationIds: [ordered[0].id, ordered[1].id],
        proposedClassification: result.value.classification, rationale: result.value.rationale,
        executionEnvelopeId: result.envelope.id, digest: digest(result.value),
      });
      for (const normalisation of ordered) next.dependencies.push({ id: dependencies.ids.next("dependency"), fromId: normalisation.id, toId: comparisonId, kind: "normalisation_compared", active: true });
      return { next, kind: "COMPARISON_PROPOSED" };
    }
    case "CONFIRM_CLASSIFICATIONS": {
      const statusFailure = requireStatus(matter, ["SYMMETRIC_REVEAL"]);
      const authorityFailure = requireCapability("confirm_classifications");
      if (statusFailure || authorityFailure) return statusFailure ?? authorityFailure!;
      if (next.comparisonProposals.length !== next.scenarios.length) return fail("MISSING_CONFIRMATION", "All five comparison proposals are required.");
      next.classifications = next.comparisonProposals.map((proposal) => ({
        id: dependencies.ids.next("classification"), comparisonProposalId: proposal.id,
        scenarioVersionId: proposal.scenarioVersionId, classification: proposal.proposedClassification,
        confirmedByActorIds: [actor.id], confirmedAt: now,
      }));
      return { next: setStatus(next, "DIVERGENCES_CLASSIFIED"), kind: "DIVERGENCES_CLASSIFIED" };
    }
    case "DRAFT_REVISION": {
      const statusFailure = requireStatus(matter, ["DIVERGENCES_CLASSIFIED", "REVISION_RETESTED"]);
      const authorityFailure = requireCapability("draft_revision");
      if (statusFailure || authorityFailure) return statusFailure ?? authorityFailure!;
      if (matter.status === "REVISION_RETESTED" && matter.retests.at(-1)?.passed) return fail("OUT_OF_ORDER_COMMAND", "A passing revision cannot be replaced out of order.");
      const revisionNumber = payloadNumber(command, "revisionNumber") ?? next.revisions.length + 1;
      if (revisionNumber !== next.revisions.length + 1) return fail("OUT_OF_ORDER_COMMAND", "Revision numbers must be sequential.");
      const result = await dependencies.model.suggestDraft(
        { revisionNumber, divergence: "Acceptance and payment outcomes differ in S01." },
        { executionId: dependencies.ids.next("execution"), now, inputDigests: next.classifications.map((entry) => digest(entry)) },
      );
      next.executionEnvelopes.push(result.envelope);
      const revisionId = dependencies.ids.next("revision");
      next.revisions.push({
        id: revisionId, sourceClauseVersionIds: ["clause-acceptance-v1"], revisionNumber,
        text: result.value.text, digest: digest(result.value.text), draftedByActorId: actor.id,
        counselApproved: false, createdAt: now,
      });
      next.dependencies.push({ id: dependencies.ids.next("dependency"), fromId: "clause-acceptance-v1", toId: revisionId, kind: "clause_has_revision", active: true });
      return { next: setStatus(next, "REVISION_DRAFTED"), kind: "REVISION_DRAFTED" };
    }
    case "RETEST_REVISION": {
      const statusFailure = requireStatus(matter, ["REVISION_DRAFTED"]);
      if (statusFailure || (actor.role !== "counsel" && actor.role !== "system")) return statusFailure ?? fail("UNAUTHORISED_ACTOR", "Only counsel or the protocol service may run the retest.");
      const revision = next.revisions.at(-1);
      const revisionId = payloadString(command, "revisionId");
      if (!revision || revision.id !== revisionId) return fail("STALE_DEPENDENCY", "Retest must use the latest revision.");
      const fixture = REVISION_FIXTURES.find((candidate) => candidate.revisionNumber === revision.revisionNumber);
      if (!fixture) return fail("STALE_DEPENDENCY", "No declared retest fixture exists for this revision.");
      const result = await dependencies.model.challengeDependencies(
        { revisionNumber: revision.revisionNumber, text: revision.text },
        { executionId: dependencies.ids.next("execution"), now, inputDigests: [revision.digest, ...next.documents.map((document) => document.digest)] },
      );
      next.executionEnvelopes.push(result.envelope);
      const retestId = dependencies.ids.next("retest");
      next.retests.push({
        id: retestId, revisionId: revision.id,
        scenarioVersionIds: next.scenarios.filter((scenario) => scenario.linkedClauseIds.includes("clause-acceptance-v1")).map((scenario) => scenario.id),
        passed: fixture.passed && result.value.dependencyIds.length === 0,
        outcome: fixture.outcome, unresolvedDependencyIds: result.value.dependencyIds,
        digest: digest({ revisionId: revision.id, fixture, dependencies: result.value.dependencyIds }), createdAt: now,
      });
      next.dependencies.push({ id: dependencies.ids.next("dependency"), fromId: revision.id, toId: retestId, kind: "revision_has_retest", active: true });
      return { next: setStatus(next, "REVISION_RETESTED"), kind: "REVISION_RETESTED" };
    }
    case "APPROVE_REVISION": {
      const statusFailure = requireStatus(matter, ["REVISION_RETESTED"]);
      const authorityFailure = requireCapability("approve_revision");
      if (statusFailure || authorityFailure) return statusFailure ?? authorityFailure!;
      const revision = next.revisions.at(-1);
      const retest = next.retests.at(-1);
      if (!revision || !retest || retest.revisionId !== revision.id) return fail("STALE_DEPENDENCY", "Approval references an incomplete revision/retest pair.");
      if (!retest.passed) return fail("MISSING_CONFIRMATION", "Counsel cannot approve a revision that failed retesting.");
      next.revisions[next.revisions.length - 1] = { ...revision, counselApproved: true };
      return { next, kind: "REVISION_APPROVED_BY_COUNSEL" };
    }
    case "ACKNOWLEDGE_RECORD": {
      const statusFailure = requireStatus(matter, ["REVISION_RETESTED"]);
      const authorityFailure = requireCapability("acknowledge_final_record");
      if (statusFailure || authorityFailure || !actorSide(actor)) return statusFailure ?? authorityFailure ?? fail("UNAUTHORISED_ACTOR", "Only a party may acknowledge the final record.");
      const revision = next.revisions.at(-1);
      const retest = next.retests.at(-1);
      if (!revision?.counselApproved || !retest?.passed) return fail("MISSING_CONFIRMATION", "A passing counsel-approved revision is required before acknowledgment.");
      if (next.acknowledgments.some((acknowledgment) => acknowledgment.actorId === actor.id)) return fail("INVALID_COMMAND", "This party already acknowledged the record.");
      const finalRecordDigest = next.finalRecordDigest ?? digest({
        matterId: next.id,
        sharedReleaseId: next.sharedReleaseId,
        classifications: next.classifications,
        revision,
        retest,
        legalStatus: next.legalStatus,
      });
      next.finalRecordDigest = finalRecordDigest;
      const signed = dependencies.signature.sign(actor.id, finalRecordDigest);
      next.acknowledgments.push({
        id: dependencies.ids.next("acknowledgment"), actorId: actor.id,
        finalRecordDigest, signature: signed.signature, signatureMethod: signed.method,
        legalEffect: "none", signedAt: now,
      });
      if (next.acknowledgments.length === 2) setStatus(next, "ACKNOWLEDGMENT_SIGNED");
      return { next, kind: "ACKNOWLEDGMENT_SIGNED_BY_PARTY" };
    }
    case "CLOSE_MATTER": {
      const statusFailure = requireStatus(matter, ["ACKNOWLEDGMENT_SIGNED"]);
      if (statusFailure || actor.role !== "system") return statusFailure ?? fail("UNAUTHORISED_ACTOR", "Only the protocol service may close the completed matter.");
      next.terminalState = "closed";
      return { next: setStatus(next, "MATTER_CLOSED"), kind: "MATTER_CLOSED" };
    }
    case "REPLACE_DOCUMENT_VERSION": {
      if (actor.role !== "reviewer" && actor.role !== "system") return fail("UNAUTHORISED_ACTOR", "Only a reviewer test actor may replace a synthetic document version.");
      const documentId = payloadString(command, "documentId");
      const document = next.documents.find((candidate) => candidate.id === documentId);
      if (!document) return fail("STALE_DEPENDENCY", "Document version does not exist.");
      const replacement = { ...document, id: `${document.id}-replacement-${document.version + 1}`, version: document.version + 1, text: `${document.text} [synthetic replacement]` };
      replacement.digest = digest(replacement);
      const invalidatedIds = [
        ...next.clauses.filter((clause) => clause.sourceDocumentId === document.id).map((clause) => clause.id),
        ...next.scenarios.map((scenario) => scenario.id), ...next.responses.map((response) => response.id),
        ...next.normalisationProposals.map((proposal) => proposal.id), ...next.comparisonProposals.map((comparison) => comparison.id),
        ...next.revisions.map((revision) => revision.id), ...next.retests.map((retest) => retest.id), ...next.acknowledgments.map((acknowledgment) => acknowledgment.id),
      ];
      next.documents.push(replacement);
      next.invalidations.push({ id: dependencies.ids.next("invalidation"), upstreamId: document.id, invalidatedIds, reason: "An immutable upstream document was superseded; all downstream artifacts require review.", createdAt: now });
      next.responses = []; next.normalisationProposals = []; next.confirmedNormalisations = []; next.comparisonProposals = [];
      next.classifications = []; next.revisions = []; next.retests = []; next.acknowledgments = []; next.finalRecordDigest = undefined; next.sharedReleaseId = undefined; next.revealAuthorisations = [];
      return { next: setStatus(next, "DOCUMENT_VERSION_LOCKED"), kind: "DOCUMENT_VERSION_REPLACED" };
    }
    case "REPLACE_SCENARIO_VERSION": {
      if (actor.role !== "reviewer" && actor.role !== "system") return fail("UNAUTHORISED_ACTOR", "Only a reviewer test actor may replace a synthetic scenario version.");
      const scenarioVersionId = payloadString(command, "scenarioVersionId");
      const scenario = next.scenarios.find((candidate) => candidate.id === scenarioVersionId);
      if (!scenario) return fail("STALE_DEPENDENCY", "Scenario version does not exist.");
      const replacement = { ...scenario, id: `${scenario.scenarioId}-v${scenario.version + 1}`, version: scenario.version + 1, facts: `${scenario.facts} [synthetic version change]`, approved: false };
      replacement.digest = digest(replacement);
      const responseIds = next.responses.filter((response) => response.scenarioVersionId === scenario.id).map((response) => response.id);
      const normalisationIds = next.confirmedNormalisations.filter((normalisation) => responseIds.includes(normalisation.responseId)).map((normalisation) => normalisation.id);
      const comparisonIds = next.comparisonProposals.filter((comparison) => comparison.scenarioVersionId === scenario.id).map((comparison) => comparison.id);
      next.scenarios.push(replacement);
      next.invalidations.push({ id: dependencies.ids.next("invalidation"), upstreamId: scenario.id, invalidatedIds: [...responseIds, ...normalisationIds, ...comparisonIds], reason: "Scenario change invalidates only its dependent responses and downstream comparisons.", createdAt: now });
      next.responses = next.responses.filter((response) => !responseIds.includes(response.id));
      next.normalisationProposals = next.normalisationProposals.filter((proposal) => !responseIds.includes(proposal.responseId));
      next.confirmedNormalisations = next.confirmedNormalisations.filter((normalisation) => !responseIds.includes(normalisation.responseId));
      next.comparisonProposals = next.comparisonProposals.filter((comparison) => comparison.scenarioVersionId !== scenario.id);
      next.classifications = next.classifications.filter((classification) => classification.scenarioVersionId !== scenario.id);
      return { next: setStatus(next, "CLAUSES_SELECTED"), kind: "SCENARIO_VERSION_REPLACED" };
    }
  }
}

export function replayMatter(events: EventEnvelope[]): PilotMatter {
  if (events.length === 0) throw new Error("Cannot replay an empty event stream.");
  let previousDigest = "";
  for (const event of events) {
    if (event.previousEventDigest !== previousDigest) throw new Error(`Event chain mismatch at ${event.eventId}.`);
    const expected = digest({ ...event, eventDigest: undefined });
    if (expected !== event.eventDigest) throw new Error(`Event digest mismatch at ${event.eventId}.`);
    previousDigest = event.eventDigest;
  }
  const snapshot = events.at(-1)!.payload.state;
  const matter = pilotMatterSchema.parse(snapshot);
  matter.matterVersion = events.at(-1)!.matterVersion;
  matter.replayDigest = digest(events.map((event) => event.eventDigest));
  return matter;
}

export function createMatterCreatedEvent(matter: PilotMatter, dependencies: PilotDependencies): EventEnvelope {
  const occurredAt = dependencies.clock.now();
  const state = { ...matter, matterVersion: 1 };
  const partial = {
    eventId: dependencies.ids.next("event"), matterId: matter.id, matterVersion: 1,
    kind: "MATTER_CREATED", actorId: PILOT_ACTOR_IDS.buyer, occurredAt,
    commandId: dependencies.ids.next("create-command"), payload: { state }, previousEventDigest: "",
  };
  return { ...partial, eventDigest: digest({ ...partial, eventDigest: undefined }) };
}

export async function executeCommand(
  events: EventEnvelope[],
  rawCommand: unknown,
  dependencies: PilotDependencies,
): Promise<{ result: CommandResult; event?: EventEnvelope; guard: GuardOutcome }> {
  const parsed = commandEnvelopeSchema.safeParse(rawCommand);
  const matter = replayMatter(events);
  const checkedAt = dependencies.clock.now();
  if (!parsed.success) {
    const message = parsed.error.issues.map((issue) => issue.message).join("; ");
    const result: CommandFailure = { ok: false, matterVersion: matter.matterVersion, code: "INVALID_COMMAND", message };
    return { result, guard: { commandId: "invalid", allowed: false, code: result.code, message, checkedAt } };
  }
  const command = parsed.data;
  const actor = matter.actors.find((candidate) => candidate.tokenDigest === digest(command.actorToken));
  if (!actor) {
    const result: CommandFailure = { ok: false, matterVersion: matter.matterVersion, code: "UNAUTHORISED_ACTOR", message: "Actor token is not recognised." };
    return { result, guard: { commandId: command.commandId, allowed: false, code: result.code, message: result.message, checkedAt } };
  }
  if (matter.terminalState !== "open") {
    const result: CommandFailure = { ok: false, matterVersion: matter.matterVersion, code: "TERMINAL_MATTER", message: `Matter is terminal: ${matter.terminalState}.` };
    return { result, guard: { commandId: command.commandId, allowed: false, code: result.code, message: result.message, checkedAt } };
  }
  if (command.expectedMatterVersion !== matter.matterVersion) {
    const result: CommandFailure = { ok: false, matterVersion: matter.matterVersion, code: "STALE_MATTER_VERSION", message: "Expected matter version does not match the current event stream." };
    return { result, guard: { commandId: command.commandId, allowed: false, code: result.code, message: result.message, checkedAt } };
  }
  const applied = await applyCommand(matter, actor, command, dependencies);
  if (isFailure(applied)) {
    const result: CommandFailure = { ok: false, matterVersion: matter.matterVersion, ...applied };
    return { result, guard: { commandId: command.commandId, allowed: false, code: result.code, message: result.message, checkedAt } };
  }
  const nextVersion = matter.matterVersion + 1;
  applied.next.matterVersion = nextVersion;
  const partial = {
    eventId: dependencies.ids.next("event"), matterId: matter.id, matterVersion: nextVersion,
    kind: applied.kind, actorId: actor.id, occurredAt: dependencies.clock.now(), commandId: command.commandId,
    payload: { state: applied.next }, previousEventDigest: events.at(-1)!.eventDigest,
  };
  const event: EventEnvelope = { ...partial, eventDigest: digest({ ...partial, eventDigest: undefined }) };
  const replayed = replayMatter([...events, event]);
  const result: CommandResult = {
    ok: true, matterVersion: replayed.matterVersion, status: replayed.status,
    projection: projectMatterForActor(replayed, actor), emittedEventIds: [event.eventId],
  };
  return {
    result,
    event,
    guard: { commandId: command.commandId, allowed: true, code: "ALLOWED", message: `Transition emitted ${event.kind}.`, checkedAt },
  };
}

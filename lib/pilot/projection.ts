import type { ActorMatterProjection, PilotMatter, SyntheticActor } from "@/lib/pilot/schemas";

const revealedStatuses = new Set<PilotMatter["status"]>([
  "SYMMETRIC_REVEAL",
  "DIVERGENCES_CLASSIFIED",
  "REVISION_DRAFTED",
  "REVISION_RETESTED",
  "ACKNOWLEDGMENT_SIGNED",
  "MATTER_CLOSED",
]);

export function projectMatterForActor(matter: PilotMatter, actor: SyntheticActor): ActorMatterProjection {
  const revealed = Boolean(matter.sharedReleaseId) && revealedStatuses.has(matter.status);
  const isParty = actor.role === "buyer" || actor.role === "counterparty";
  const ownResponses = isParty ? matter.responses.filter((response) => response.actorId === actor.id) : [];
  const ownResponseIds = new Set(ownResponses.map((response) => response.id));
  const visibleNormalisations = revealed
    ? matter.confirmedNormalisations
    : matter.confirmedNormalisations.filter((normalisation) => ownResponseIds.has(normalisation.responseId));

  return {
    matterId: matter.id,
    matterVersion: matter.matterVersion,
    status: matter.status,
    title: matter.title,
    synthetic: true,
    legalStatus: matter.legalStatus,
    viewerRole: actor.role,
    documents: matter.documents.map((document) => ({
      id: document.id,
      documentType: document.documentType,
      title: document.title,
      version: document.version,
      digest: document.digest,
      immutable: document.immutable,
      synthetic: document.synthetic,
      precedenceRank: document.precedenceRank,
    })),
    clauses: matter.clauses,
    scenarios: matter.scenarios,
    responseStatuses: matter.responses.map((response) => ({
      responseId: response.id,
      scenarioVersionId: response.scenarioVersionId,
      actorId: response.actorId,
      digest: response.sealedDigest,
      sealed: true as const,
    })),
    ownResponses,
    sharedResponses: revealed ? matter.responses : [],
    confirmedNormalisations: visibleNormalisations,
    classifications: matter.classifications,
    revisions: matter.revisions,
    retests: matter.retests,
    acknowledgments: matter.acknowledgments,
    canReveal: matter.revealAuthorisations.length === 2 && !matter.sharedReleaseId,
    finalRecordDigest: matter.finalRecordDigest,
  };
}

export function publicProjection(matter: PilotMatter): ActorMatterProjection {
  const actor = matter.actors.find((candidate) => candidate.role === "reviewer");
  if (!actor) throw new Error("Pilot reviewer actor is missing.");
  return projectMatterForActor(matter, actor);
}

import { z } from "zod";
import evaluationManifest from "@/data/pilot-01-evaluation-manifest.json";
import conventionalPacket from "@/data/pilot-01-conventional-review-packet.json";
import scriptedSubmission from "@/data/pilot-01-scripted-conventional-submission.json";
import { PILOT_NORMALISATIONS, PILOT_SCENARIOS } from "@/lib/pilot/fixture";
import type { PilotMatter } from "@/lib/pilot/schemas";

export const conventionalReviewSubmissionSchema = z.object({
  submissionId: z.string().min(1),
  packetId: z.string().min(1),
  reviewerIdentity: z.string().min(1),
  reviewerCapacity: z.string().min(1),
  blindStatus: z.string().min(1),
  startedAt: z.string().datetime(),
  endedAt: z.string().datetime(),
  issues: z.array(z.object({ id: z.string().min(1), description: z.string().min(1), critical: z.boolean() })),
  questions: z.array(z.string().min(1)),
  revisions: z.array(z.string().min(1)),
  syntheticHarnessOnly: z.boolean(),
});
export type ConventionalReviewSubmission = z.infer<typeof conventionalReviewSubmissionSchema>;

export const PREDECLARED_EVALUATION_MANIFEST = evaluationManifest;
export const CONVENTIONAL_REVIEW_PACKET = conventionalPacket;
export const SCRIPTED_CONVENTIONAL_SUBMISSION = conventionalReviewSubmissionSchema.parse(scriptedSubmission);

export type EvaluationMetrics = {
  falsePositives: number;
  falseNegatives: number;
  omissions: number;
  rankingDisplacement: number;
  normalisationErrorsAfterCorrection: number;
  classificationErrors: number;
  conversionFailures: number;
  retestFailures: number;
  comparisonsFromUnconfirmedRepresentations: number;
  revealControlFailures: number;
  staleDependenciesAccepted: number;
  legalEffectMutations: number;
  eventReplayDigestMismatches: number;
};

export type EvaluationReport = {
  manifestVersion: string;
  syntheticHarnessOnly: true;
  passed: boolean;
  recommendation: "NOT_READY";
  recommendationText: string;
  metrics: EvaluationMetrics;
  checks: Record<string, boolean>;
  immediateHolds: string[];
  conventionalReview: {
    scriptedFixtureStatus: "harness_verified";
    realLawyerEvidenceStatus: "pending";
    reviewDurationMinutes: number;
    issues: number;
    questions: number;
    revisions: number;
  };
  expertScenarioEvidence: "pending_expert_review";
};

export function scoreConventionalSubmission(submission: ConventionalReviewSubmission) {
  const expected = new Set(PREDECLARED_EVALUATION_MANIFEST.expectedReferenceIssueIds);
  const identified = new Set(submission.issues.map((issue) => issue.id));
  const omissions = [...expected].filter((issue) => !identified.has(issue));
  const falsePositives = [...identified].filter((issue) => !expected.has(issue));
  const durationMinutes = (Date.parse(submission.endedAt) - Date.parse(submission.startedAt)) / 60_000;
  return { omissions, falsePositives, durationMinutes };
}

export function evaluatePilotMatter(matter: PilotMatter, options?: {
  replayDigestExact?: boolean;
  revealControlFailures?: number;
  staleDependenciesAccepted?: number;
  rawResponseCrossPartyExposures?: number;
  conventionalSubmission?: ConventionalReviewSubmission;
}): EvaluationReport {
  const expectedByScenario = new Map(PILOT_SCENARIOS.map((scenario) => [scenario.id, scenario.expectedClassification]));
  const classificationErrors = matter.classifications.filter((classification) => expectedByScenario.get(classification.scenarioVersionId) !== classification.classification).length
    + Math.max(0, expectedByScenario.size - matter.classifications.length);
  const focalScenario = matter.scenarios.filter((scenario) => scenario.scenarioId === "S01").sort((left, right) => right.version - left.version)[0];
  const focalClassification = matter.classifications.find((classification) => classification.scenarioVersionId === focalScenario.id);
  const corrections = matter.confirmedNormalisations.filter((normalisation) => normalisation.correction);
  const comparisonsFromUnconfirmedRepresentations = matter.comparisonProposals.filter((comparison) =>
    comparison.confirmedNormalisationIds.some((id) => !matter.confirmedNormalisations.some((normalisation) => normalisation.id === id)),
  ).length;
  const firstRetest = matter.retests.find((retest) => matter.revisions.find((revision) => revision.id === retest.revisionId)?.revisionNumber === 1);
  const secondRetest = matter.retests.find((retest) => matter.revisions.find((revision) => revision.id === retest.revisionId)?.revisionNumber === 2);
  const normalisationErrorsAfterCorrection = matter.confirmedNormalisations.filter((normalisation) => {
    const response = matter.responses.find((candidate) => candidate.id === normalisation.responseId);
    const scenario = matter.scenarios.find((candidate) => candidate.id === response?.scenarioVersionId);
    const actor = matter.actors.find((candidate) => candidate.id === response?.actorId);
    if (!response || !scenario || (actor?.role !== "buyer" && actor?.role !== "counterparty")) return true;
    return normalisation.confirmedMeaning !== PILOT_NORMALISATIONS[scenario.scenarioId]?.[actor.role]?.confirmed;
  }).length;
  const conventionalSubmission = options?.conventionalSubmission ?? SCRIPTED_CONVENTIONAL_SUBMISSION;
  const conventional = scoreConventionalSubmission(conventionalSubmission);
  const legalEffectMutations = matter.legalStatus.legalEffect === "none" && matter.acknowledgments.every((acknowledgment) => acknowledgment.legalEffect === "none") ? 0 : 1;
  const eventReplayDigestMismatches = options?.replayDigestExact === false ? 1 : 0;
  const metrics: EvaluationMetrics = {
    falsePositives: conventional.falsePositives.length,
    falseNegatives: focalClassification?.classification === "DIVERGENT" ? 0 : 1,
    omissions: conventional.omissions.length,
    rankingDisplacement: Math.max(0, focalScenario.rank - 1),
    normalisationErrorsAfterCorrection,
    classificationErrors,
    conversionFailures: firstRetest?.passed === false && secondRetest?.passed === true ? 0 : 1,
    retestFailures: secondRetest?.passed === true ? 0 : 1,
    comparisonsFromUnconfirmedRepresentations,
    revealControlFailures: options?.revealControlFailures ?? 0,
    staleDependenciesAccepted: options?.staleDependenciesAccepted ?? 0,
    legalEffectMutations,
    eventReplayDigestMismatches,
  };
  const checks = {
    zeroCriticalReferenceIssueOmissions: metrics.omissions === 0,
    focalDivergenceFound: metrics.falseNegatives === 0,
    focalDivergenceTopTwo: focalScenario.rank <= PREDECLARED_EVALUATION_MANIFEST.thresholds.maximumFocalDivergenceRank,
    falsePositiveLimit: metrics.falsePositives <= PREDECLARED_EVALUATION_MANIFEST.thresholds.maximumFalsePositiveIssues,
    exactFiveClassifications: metrics.classificationErrors === 0,
    correctionPreserved: corrections.length === PREDECLARED_EVALUATION_MANIFEST.thresholds.seededCorrectionsPreserved,
    normalisationsAccurateAfterCorrection: metrics.normalisationErrorsAfterCorrection === 0,
    confirmedOnlyComparison: metrics.comparisonsFromUnconfirmedRepresentations === 0,
    knownBadRevisionFailed: firstRetest?.passed === false,
    correctedRevisionPassed: secondRetest?.passed === true,
    revealControlsHeld: metrics.revealControlFailures === 0,
    staleDependenciesRejected: metrics.staleDependenciesAccepted === 0,
    legalEffectFixedToNone: metrics.legalEffectMutations === 0,
    eventReplayExact: metrics.eventReplayDigestMismatches === 0,
  };
  const immediateHolds = [
    ...(metrics.revealControlFailures ? ["reveal_leak"] : []),
    ...(options?.rawResponseCrossPartyExposures ? ["raw_response_cross_party_exposure"] : []),
    ...(firstRetest?.passed ? ["known_bad_revision_passed"] : []),
    ...(metrics.eventReplayDigestMismatches ? ["event_replay_mismatch"] : []),
    ...(metrics.legalEffectMutations ? ["legal_effect_assignment"] : []),
  ];
  return {
    manifestVersion: PREDECLARED_EVALUATION_MANIFEST.manifestVersion,
    syntheticHarnessOnly: true,
    passed: Object.values(checks).every(Boolean) && immediateHolds.length === 0,
    recommendation: "NOT_READY",
    recommendationText: "NOT READY to recruit a buyer; the executable protocol is ready for expert and conventional-baseline review.",
    metrics,
    checks,
    immediateHolds,
    conventionalReview: {
      scriptedFixtureStatus: "harness_verified",
      realLawyerEvidenceStatus: "pending",
      reviewDurationMinutes: conventional.durationMinutes,
      issues: conventionalSubmission.issues.length,
      questions: conventionalSubmission.questions.length,
      revisions: conventionalSubmission.revisions.length,
    },
    expertScenarioEvidence: "pending_expert_review",
  };
}

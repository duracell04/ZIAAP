import { describe, expect, it } from "vitest";
import {
  CONVENTIONAL_REVIEW_PACKET,
  evaluatePilotMatter,
  PREDECLARED_EVALUATION_MANIFEST,
  scoreConventionalSubmission,
  SCRIPTED_CONVENTIONAL_SUBMISSION,
} from "@/lib/pilot/evaluation";
import { PilotRuntime } from "@/lib/pilot/runtime";

async function completedMatter() {
  const runtime = new PilotRuntime();
  const { matterId } = await runtime.createDemo();
  for (const stage of ["contract", "scenarios", "expectations", "divergence", "retest"] as const) await runtime.advanceDemo(matterId, stage);
  return runtime.matter(matterId);
}

describe("predeclared Pilot 01 evaluation harness", () => {
  it("scores the scripted submission only as harness evidence", () => {
    expect(PREDECLARED_EVALUATION_MANIFEST.declaredBeforeResults).toBe(true);
    expect(CONVENTIONAL_REVIEW_PACKET.documents).toHaveLength(6);
    expect(CONVENTIONAL_REVIEW_PACKET.documents.every((document) => document.text.length > 0)).toBe(true);
    expect(CONVENTIONAL_REVIEW_PACKET).not.toHaveProperty("expectedReferenceIssueIds");
    expect(CONVENTIONAL_REVIEW_PACKET).not.toHaveProperty("expectedReferenceIssues");
    const score = scoreConventionalSubmission(SCRIPTED_CONVENTIONAL_SUBMISSION);
    expect(score).toMatchObject({ omissions: [], falsePositives: [], durationMinutes: 30 });
    expect(SCRIPTED_CONVENTIONAL_SUBMISSION.syntheticHarnessOnly).toBe(true);
  });

  it("passes the deterministic protocol while retaining a NOT_READY recruitment recommendation", async () => {
    const report = evaluatePilotMatter(await completedMatter(), { replayDigestExact: true });
    expect(report.passed).toBe(true);
    expect(report.immediateHolds).toEqual([]);
    expect(report.recommendation).toBe("NOT_READY");
    expect(report.conventionalReview.realLawyerEvidenceStatus).toBe("pending");
    expect(report.expertScenarioEvidence).toBe("pending_expert_review");
  });

  it("fails scoring when each material output class is deliberately corrupted", async () => {
    const base = await completedMatter();
    const classificationMutation = structuredClone(base);
    classificationMutation.classifications[0].classification = "ALIGNED";
    expect(evaluatePilotMatter(classificationMutation).passed).toBe(false);

    const correctionMutation = structuredClone(base);
    correctionMutation.confirmedNormalisations = correctionMutation.confirmedNormalisations.map((entry) => ({ ...entry, correction: false }));
    expect(evaluatePilotMatter(correctionMutation).checks.correctionPreserved).toBe(false);

    const normalisationMutation = structuredClone(base);
    normalisationMutation.confirmedNormalisations[0].confirmedMeaning = "corrupted confirmed meaning";
    expect(evaluatePilotMatter(normalisationMutation).checks.normalisationsAccurateAfterCorrection).toBe(false);

    const comparisonMutation = structuredClone(base);
    comparisonMutation.comparisonProposals[0].confirmedNormalisationIds[0] = "missing-confirmation";
    expect(evaluatePilotMatter(comparisonMutation).metrics.comparisonsFromUnconfirmedRepresentations).toBe(1);

    const retestMutation = structuredClone(base);
    retestMutation.retests[0].passed = true;
    expect(evaluatePilotMatter(retestMutation).immediateHolds).toContain("known_bad_revision_passed");

    const passingRetestMutation = structuredClone(base);
    passingRetestMutation.retests[1].passed = false;
    expect(evaluatePilotMatter(passingRetestMutation).checks.correctedRevisionPassed).toBe(false);

    const rankingMutation = structuredClone(base);
    rankingMutation.scenarios.find((scenario) => scenario.scenarioId === "S01")!.rank = 5;
    expect(evaluatePilotMatter(rankingMutation).checks.focalDivergenceTopTwo).toBe(false);

    const conventionalMutation = structuredClone(SCRIPTED_CONVENTIONAL_SUBMISSION);
    conventionalMutation.issues.shift();
    conventionalMutation.issues.push({ id: "false-positive", description: "Deliberate scorer mutation", critical: false });
    expect(evaluatePilotMatter(base, { conventionalSubmission: conventionalMutation }).passed).toBe(false);

    expect(evaluatePilotMatter(base, { revealControlFailures: 1 }).immediateHolds).toContain("reveal_leak");
    expect(evaluatePilotMatter(base, { rawResponseCrossPartyExposures: 1 }).immediateHolds).toContain("raw_response_cross_party_exposure");
    expect(evaluatePilotMatter(base, { staleDependenciesAccepted: 1 }).checks.staleDependenciesRejected).toBe(false);

    const legalEffectMutation = structuredClone(base);
    legalEffectMutation.legalStatus.legalEffect = "contractual" as "none";
    expect(evaluatePilotMatter(legalEffectMutation).immediateHolds).toContain("legal_effect_assignment");

    const replayMutation = evaluatePilotMatter(base, { replayDigestExact: false });
    expect(replayMutation.immediateHolds).toContain("event_replay_mismatch");
  });
});

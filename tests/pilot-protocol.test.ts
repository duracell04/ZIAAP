import { describe, expect, it } from "vitest";
import { PILOT_ACTOR_TOKENS, PILOT_NORMALISATIONS, PILOT_RESPONSES } from "@/lib/pilot/fixture";
import { replayMatter } from "@/lib/pilot/kernel";
import { FixtureModelAdapter, MockLocalPrivateModelAdapter } from "@/lib/pilot/model";
import { PilotRuntime } from "@/lib/pilot/runtime";
import type { CommandEnvelope } from "@/lib/pilot/schemas";

let testCommandSequence = 0;

async function dispatch(
  runtime: PilotRuntime,
  matterId: string,
  actorToken: string,
  kind: CommandEnvelope["kind"],
  payload: Record<string, unknown> = {},
  options?: { commandId?: string; expectedMatterVersion?: number },
) {
  const matter = runtime.matter(matterId);
  return runtime.dispatch(matterId, {
    commandId: options?.commandId ?? `test-${kind}-${matter.matterVersion}-${++testCommandSequence}`,
    expectedMatterVersion: options?.expectedMatterVersion ?? matter.matterVersion,
    actorToken,
    kind,
    payload,
  });
}

describe("C0.5 event-sourced Pilot 01 protocol", () => {
  it("executes the complete success path with a failed first and passing second retest", async () => {
    const runtime = new PilotRuntime();
    const { matterId } = await runtime.createDemo();
    expect(runtime.matter(matterId).status).toBe("DOCUMENT_VERSION_LOCKED");

    for (const stage of ["contract", "scenarios", "expectations", "divergence", "retest"] as const) {
      await runtime.advanceDemo(matterId, stage);
    }

    const matter = runtime.matter(matterId);
    expect(matter.status).toBe("MATTER_CLOSED");
    expect(matter.documents).toHaveLength(6);
    expect(matter.clauses.filter((clause) => clause.selected)).toHaveLength(3);
    expect(matter.scenarios).toHaveLength(5);
    expect(matter.scenarios.every((scenario) => scenario.reviewStatus === "pending_expert_review")).toBe(true);
    expect(matter.responses).toHaveLength(10);
    expect(matter.confirmedNormalisations).toHaveLength(10);
    expect(matter.confirmedNormalisations.filter((normalisation) => normalisation.correction)).toHaveLength(1);
    expect(matter.classifications.map((entry) => entry.classification).sort()).toEqual([
      "ALIGNED", "CONSCIOUSLY_OPEN", "DIVERGENT", "DRAFTING_ERROR", "INSUFFICIENT_INFORMATION",
    ].sort());
    expect(matter.retests.map((retest) => retest.passed)).toEqual([false, true]);
    expect(matter.revisions.at(-1)?.counselApproved).toBe(true);
    expect(matter.acknowledgments).toHaveLength(2);
    expect(matter.acknowledgments.every((acknowledgment) => acknowledgment.legalEffect === "none" && acknowledgment.signatureMethod === "synthetic_test_only")).toBe(true);
    expect(new Set(matter.acknowledgments.map((acknowledgment) => acknowledgment.finalRecordDigest))).toEqual(new Set([matter.finalRecordDigest]));
    expect(runtime.record(matterId)?.legalStatus.legalEffect).toBe("none");
    expect(runtime.review(matterId).eventReplay.exactMatch).toBe(true);
  });

  it("filters party-private originals until one symmetric release exists", async () => {
    const runtime = new PilotRuntime();
    const { matterId } = await runtime.createDemo();
    await runtime.advanceDemo(matterId, "contract");
    await runtime.advanceDemo(matterId, "scenarios");
    await runtime.advanceDemo(matterId, "expectations");

    const buyer = runtime.projection(matterId, PILOT_ACTOR_TOKENS.buyer)!;
    const counterparty = runtime.projection(matterId, PILOT_ACTOR_TOKENS.counterparty)!;
    const reviewer = runtime.review(matterId);
    expect(buyer.ownResponses).toHaveLength(5);
    expect(counterparty.ownResponses).toHaveLength(5);
    expect(buyer.sharedResponses).toHaveLength(0);
    expect(counterparty.sharedResponses).toHaveLength(0);
    expect(buyer.confirmedNormalisations).toHaveLength(5);
    expect(counterparty.confirmedNormalisations).toHaveLength(5);
    expect(reviewer.matter.responses).toHaveLength(0);
    expect(JSON.stringify(reviewer.events)).not.toContain(PILOT_NORMALISATIONS.S01.buyer.confirmed);

    await runtime.advanceDemo(matterId, "divergence");
    expect(runtime.projection(matterId, PILOT_ACTOR_TOKENS.buyer)?.sharedResponses).toHaveLength(10);
    expect(runtime.projection(matterId, PILOT_ACTOR_TOKENS.counterparty)?.sharedResponses).toHaveLength(10);
  });

  it("fails closed for premature or unilateral reveal and unconfirmed comparison", async () => {
    const runtime = new PilotRuntime();
    const { matterId } = await runtime.createDemo();
    await runtime.advanceDemo(matterId, "contract");
    await runtime.advanceDemo(matterId, "scenarios");

    const premature = await dispatch(runtime, matterId, PILOT_ACTOR_TOKENS.buyer, "AUTHORISE_REVEAL");
    expect(premature).toMatchObject({ ok: false, code: "OUT_OF_ORDER_COMMAND" });

    await runtime.advanceDemo(matterId, "expectations");
    await dispatch(runtime, matterId, PILOT_ACTOR_TOKENS.buyer, "AUTHORISE_REVEAL");
    const unilateral = await dispatch(runtime, matterId, PILOT_ACTOR_TOKENS.system, "CREATE_SYMMETRIC_REVEAL");
    expect(unilateral).toMatchObject({ ok: false, code: "INCOMPLETE_BILATERAL_REVEAL" });
    expect(runtime.matter(matterId).sharedReleaseId).toBeUndefined();
  });

  it("rejects sealed-content mutation, stale versions, illegal effect, and unauthorised actors", async () => {
    const runtime = new PilotRuntime();
    const { matterId } = await runtime.createDemo();
    await runtime.advanceDemo(matterId, "contract");
    await runtime.advanceDemo(matterId, "scenarios");
    let matter = runtime.matter(matterId);
    for (const scenario of matter.scenarios) {
      for (const side of ["buyer", "counterparty"] as const) {
        await dispatch(runtime, matterId, PILOT_ACTOR_TOKENS[side], "SUBMIT_RESPONSE", {
          scenarioVersionId: scenario.id,
          originalResponse: PILOT_RESPONSES[scenario.scenarioId][side],
        });
      }
    }
    matter = runtime.matter(matterId);
    const response = matter.responses[0];
    const mutation = await dispatch(runtime, matterId, PILOT_ACTOR_TOKENS.system, "PROPOSE_NORMALISATION", {
      responseId: response.id,
      sealedDigest: "not-the-sealed-digest",
    });
    expect(mutation).toMatchObject({ ok: false, code: "SEALED_CONTENT_DIGEST_MISMATCH" });

    const stale = await dispatch(runtime, matterId, PILOT_ACTOR_TOKENS.buyer, "AUTHORISE_REVEAL", {}, { expectedMatterVersion: 1 });
    expect(stale).toMatchObject({ ok: false, code: "STALE_MATTER_VERSION" });

    const legalEffect = await dispatch(runtime, matterId, PILOT_ACTOR_TOKENS.buyer, "AUTHORISE_REVEAL", { legalEffect: "contractual" });
    expect(legalEffect).toMatchObject({ ok: false, code: "FORBIDDEN_LEGAL_EFFECT" });

    const unauthorised = await dispatch(runtime, matterId, "unknown-token", "AUTHORISE_REVEAL");
    expect(unauthorised).toMatchObject({ ok: false, code: "UNAUTHORISED_ACTOR" });
  });

  it("provides optimistic concurrency and idempotent command results", async () => {
    const runtime = new PilotRuntime();
    runtime.resetDemo();
    const matterId = "pilot-c05-demo";
    const version = runtime.matter(matterId).matterVersion;
    const command = {
      commandId: "stable-command-id",
      expectedMatterVersion: version,
      actorToken: PILOT_ACTOR_TOKENS.system,
      kind: "CONFIRM_PAYMENT" as const,
      payload: {},
    };
    const first = await runtime.dispatch(matterId, command);
    const second = await runtime.dispatch(matterId, command);
    expect(first).toEqual(second);
    expect(runtime.repository.events(matterId)).toHaveLength(2);

    const conflicting = await runtime.dispatch(matterId, { ...command, commandId: "conflict", actorToken: PILOT_ACTOR_TOKENS.buyer });
    expect(conflicting).toMatchObject({ ok: false, code: "STALE_MATTER_VERSION" });
  });

  it("covers refusal, withdrawal and independent authority failure branches", async () => {
    const refusalRuntime = new PilotRuntime();
    refusalRuntime.resetDemo();
    const matterId = "pilot-c05-demo";
    await dispatch(refusalRuntime, matterId, PILOT_ACTOR_TOKENS.system, "CONFIRM_PAYMENT");
    await dispatch(refusalRuntime, matterId, PILOT_ACTOR_TOKENS.buyer, "CONFIRM_BUYER_AUTHORITY");
    await dispatch(refusalRuntime, matterId, PILOT_ACTOR_TOKENS.buyer, "INVITE_COUNTERPARTY");
    const refusal = await dispatch(refusalRuntime, matterId, PILOT_ACTOR_TOKENS.counterparty, "REFUSE_INVITATION");
    expect(refusal).toMatchObject({ ok: true, status: "INVITATION_REFUSED" });
    expect(refusalRuntime.matter(matterId).terminalState).toBe("refused");
    expect(await dispatch(refusalRuntime, matterId, PILOT_ACTOR_TOKENS.system, "LOCK_DOCUMENT_VERSION")).toMatchObject({ ok: false, code: "TERMINAL_MATTER" });

    const withdrawalRuntime = new PilotRuntime();
    const created = await withdrawalRuntime.createDemo();
    const authorityFailure = await dispatch(withdrawalRuntime, created.matterId, PILOT_ACTOR_TOKENS.buyer, "SELECT_CLAUSES");
    expect(authorityFailure).toMatchObject({ ok: false, code: "UNAUTHORISED_ACTOR" });
    const withdrawal = await dispatch(withdrawalRuntime, created.matterId, PILOT_ACTOR_TOKENS.counterparty, "WITHDRAW");
    expect(withdrawal).toMatchObject({ ok: true, status: "MATTER_WITHDRAWN" });
    expect(withdrawalRuntime.matter(created.matterId).terminalState).toBe("withdrawn");
  });

  it("preserves originals and creates scoped invalidation records for changed scenarios", async () => {
    const runtime = new PilotRuntime();
    const { matterId } = await runtime.createDemo();
    await runtime.advanceDemo(matterId, "contract");
    await runtime.advanceDemo(matterId, "scenarios");
    const original = runtime.matter(matterId).scenarios.find((scenario) => scenario.scenarioId === "S01")!;
    const replaced = await dispatch(runtime, matterId, PILOT_ACTOR_TOKENS.reviewer, "REPLACE_SCENARIO_VERSION", { scenarioVersionId: original.id });
    expect(replaced.ok).toBe(true);
    const matter = runtime.matter(matterId);
    expect(matter.scenarios.filter((scenario) => scenario.scenarioId === "S01")).toHaveLength(2);
    expect(matter.invalidations.at(-1)?.upstreamId).toBe(original.id);
    await dispatch(runtime, matterId, PILOT_ACTOR_TOKENS.counsel, "APPROVE_SCENARIOS");
    const staleResponse = await dispatch(runtime, matterId, PILOT_ACTOR_TOKENS.buyer, "SUBMIT_RESPONSE", {
      scenarioVersionId: original.id,
      originalResponse: "stale response",
    });
    expect(staleResponse).toMatchObject({ ok: false, code: "STALE_DEPENDENCY" });
  });

  it("rejects stale normalisation and revision dependencies", async () => {
    const normalisationRuntime = new PilotRuntime();
    const created = await normalisationRuntime.createDemo();
    await normalisationRuntime.advanceDemo(created.matterId, "contract");
    await normalisationRuntime.advanceDemo(created.matterId, "scenarios");
    const matter = normalisationRuntime.matter(created.matterId);
    for (const scenario of matter.scenarios) for (const side of ["buyer", "counterparty"] as const) {
      await dispatch(normalisationRuntime, created.matterId, PILOT_ACTOR_TOKENS[side], "SUBMIT_RESPONSE", {
        scenarioVersionId: scenario.id, originalResponse: PILOT_RESPONSES[scenario.scenarioId][side],
      });
    }
    expect(await dispatch(normalisationRuntime, created.matterId, PILOT_ACTOR_TOKENS.system, "PROPOSE_NORMALISATION", {
      responseId: "stale-response", sealedDigest: "stale",
    })).toMatchObject({ ok: false, code: "STALE_DEPENDENCY" });

    const revisionRuntime = new PilotRuntime();
    const revisionMatter = await revisionRuntime.createDemo();
    for (const stage of ["contract", "scenarios", "expectations", "divergence"] as const) await revisionRuntime.advanceDemo(revisionMatter.matterId, stage);
    await dispatch(revisionRuntime, revisionMatter.matterId, PILOT_ACTOR_TOKENS.counsel, "DRAFT_REVISION", { revisionNumber: 1 });
    expect(await dispatch(revisionRuntime, revisionMatter.matterId, PILOT_ACTOR_TOKENS.system, "RETEST_REVISION", {
      revisionId: "stale-revision",
    })).toMatchObject({ ok: false, code: "STALE_DEPENDENCY" });
  });

  it("detects event-chain corruption during replay", async () => {
    const runtime = new PilotRuntime();
    const { matterId } = await runtime.createDemo();
    const events = runtime.repository.events(matterId);
    events[1] = { ...events[1], previousEventDigest: "corrupted" };
    expect(() => replayMatter(events)).toThrow(/Event chain mismatch/);
  });

  it("keeps fixture and mocked-local adapters contract-compatible without granting transition access", async () => {
    const context = { executionId: "exec-1", now: "2026-07-24T00:00:00.000Z", inputDigests: ["input"] };
    for (const model of [new FixtureModelAdapter(), new MockLocalPrivateModelAdapter()]) {
      const normalisation = await model.normaliseResponse({ scenarioId: "S02", side: "buyer", response: "fixture" }, context);
      const comparison = await model.compareSemantics({ scenarioId: "S02", meanings: [normalisation.value.meaning, normalisation.value.meaning] }, context);
      expect(comparison.value.classification).toBe("ALIGNED");
      expect(comparison.envelope.dataBoundary).toBe("synthetic_only");
      expect(model).not.toHaveProperty("dispatch");
    }
  });
});

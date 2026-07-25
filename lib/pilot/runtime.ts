import { digest } from "@/lib/pilot/digest";
import { evaluatePilotMatter, type EvaluationReport } from "@/lib/pilot/evaluation";
import {
  PILOT_ACTOR_TOKENS,
  PILOT_NORMALISATIONS,
  PILOT_RESPONSES,
  createInitialPilotMatter,
} from "@/lib/pilot/fixture";
import {
  createMatterCreatedEvent,
  executeCommand,
  replayMatter,
  type PilotClock,
  type PilotDependencies,
  type PilotIdGenerator,
  type TestInvitationAdapter,
  type TestPaymentAdapter,
  type TestSignatureAdapter,
} from "@/lib/pilot/kernel";
import { FixtureModelAdapter, type PilotModelAdapter } from "@/lib/pilot/model";
import { projectMatterForActor, publicProjection } from "@/lib/pilot/projection";
import {
  commandEnvelopeSchema,
  type ActorMatterProjection,
  type CommandEnvelope,
  type CommandFailure,
  type CommandResult,
  type EventEnvelope,
  type GuardOutcome,
  type PilotMatter,
} from "@/lib/pilot/schemas";

type MatterStream = {
  events: EventEnvelope[];
  commandResults: Map<string, CommandResult>;
  guardOutcomes: GuardOutcome[];
};

export interface EventSourcedMatterRepository {
  reset(): void;
  create(event: EventEnvelope): void;
  events(matterId: string): EventEnvelope[];
  append(matterId: string, event: EventEnvelope, commandId: string, result: CommandResult, guard: GuardOutcome): void;
  recordFailure(matterId: string, commandId: string, result: CommandFailure, guard: GuardOutcome): void;
  commandResult(matterId: string, commandId: string): CommandResult | undefined;
  guardOutcomes(matterId: string): GuardOutcome[];
}

export class InMemoryEventSourcedMatterRepository implements EventSourcedMatterRepository {
  private readonly streams = new Map<string, MatterStream>();

  reset() { this.streams.clear(); }

  create(event: EventEnvelope) {
    this.streams.set(event.matterId, { events: [structuredClone(event)], commandResults: new Map(), guardOutcomes: [] });
  }

  private stream(matterId: string): MatterStream {
    const stream = this.streams.get(matterId);
    if (!stream) throw new Error(`Unknown pilot matter ${matterId}.`);
    return stream;
  }

  events(matterId: string) { return structuredClone(this.stream(matterId).events); }

  append(matterId: string, event: EventEnvelope, commandId: string, result: CommandResult, guard: GuardOutcome) {
    const stream = this.stream(matterId);
    stream.events.push(structuredClone(event));
    stream.commandResults.set(commandId, structuredClone(result));
    stream.guardOutcomes.push(structuredClone(guard));
  }

  recordFailure(matterId: string, commandId: string, result: CommandFailure, guard: GuardOutcome) {
    const stream = this.stream(matterId);
    stream.commandResults.set(commandId, structuredClone(result));
    stream.guardOutcomes.push(structuredClone(guard));
  }

  commandResult(matterId: string, commandId: string) {
    const result = this.stream(matterId).commandResults.get(commandId);
    return result ? structuredClone(result) : undefined;
  }

  guardOutcomes(matterId: string) { return structuredClone(this.stream(matterId).guardOutcomes); }
}

export class DeterministicPilotAdapters implements PilotClock, PilotIdGenerator, TestPaymentAdapter, TestInvitationAdapter, TestSignatureAdapter {
  private counter = 0;
  private timestamp = Date.parse("2026-07-24T09:00:00.000Z");

  next(prefix: string): string { this.counter += 1; return `${prefix}-${String(this.counter).padStart(5, "0")}`; }
  now(): string { this.timestamp += 1_000; return new Date(this.timestamp).toISOString(); }
  confirm(reference: string) { void reference; return { confirmed: true as const, adapter: "deterministic_test_payment" as const }; }
  send(actorId: string) { void actorId; return { sent: true as const, adapter: "deterministic_test_invitation" as const }; }
  sign(actorId: string, recordDigest: string) { return { signature: digest({ actorId, recordDigest, fixture: "c0.5" }), method: "synthetic_test_only" as const }; }
}

export type PilotReviewProjection = {
  matter: PilotMatter;
  events: Array<Omit<EventEnvelope, "payload"> & { payload: { status: string; snapshotDigest: string } }>;
  reviewerProjection: ActorMatterProjection;
  roleProjections: Record<"buyer" | "counterparty" | "reviewer", {
    viewerRole: "buyer" | "counterparty" | "reviewer";
    ownResponseCount: number;
    sharedResponseCount: number;
    confirmedNormalisationCount: number;
    visibleResponseDigests: string[];
  }>;
  dependencies: PilotMatter["dependencies"];
  invalidations: PilotMatter["invalidations"];
  executionEnvelopes: PilotMatter["executionEnvelopes"];
  guardOutcomes: GuardOutcome[];
  eventReplay: { eventCount: number; replayDigest: string; exactMatch: boolean };
  evaluation: EvaluationReport;
};

export class PilotRuntime {
  readonly repository: EventSourcedMatterRepository;
  readonly dependencies: PilotDependencies;

  constructor(options?: { repository?: EventSourcedMatterRepository; model?: PilotModelAdapter; adapters?: DeterministicPilotAdapters }) {
    const adapters = options?.adapters ?? new DeterministicPilotAdapters();
    this.repository = options?.repository ?? new InMemoryEventSourcedMatterRepository();
    this.dependencies = {
      clock: adapters,
      ids: adapters,
      payment: adapters,
      invitation: adapters,
      signature: adapters,
      model: options?.model ?? new FixtureModelAdapter(),
    };
  }

  resetDemo(): PilotMatter {
    this.repository.reset();
    const matter = createInitialPilotMatter("pilot-c05-demo");
    const event = createMatterCreatedEvent(matter, this.dependencies);
    this.repository.create(event);
    return replayMatter([event]);
  }

  matter(matterId: string): PilotMatter { return replayMatter(this.repository.events(matterId)); }

  async dispatch(matterId: string, rawCommand: unknown): Promise<CommandResult> {
    const commandId = typeof rawCommand === "object" && rawCommand !== null && "commandId" in rawCommand
      ? String((rawCommand as { commandId: unknown }).commandId)
      : "invalid";
    const cached = this.repository.commandResult(matterId, commandId);
    if (cached) return cached;
    const executed = await executeCommand(this.repository.events(matterId), rawCommand, this.dependencies);
    if (executed.event) {
      this.repository.append(matterId, executed.event, commandId, executed.result, executed.guard);
    } else {
      this.repository.recordFailure(matterId, commandId, executed.result as CommandFailure, executed.guard);
    }
    return executed.result;
  }

  private async command(matterId: string, actorToken: string, kind: CommandEnvelope["kind"], payload: Record<string, unknown> = {}) {
    const current = this.matter(matterId);
    const envelope = commandEnvelopeSchema.parse({
      commandId: this.dependencies.ids.next("command"),
      expectedMatterVersion: current.matterVersion,
      actorToken,
      kind,
      payload,
    });
    const result = await this.dispatch(matterId, envelope);
    if (!result.ok) throw new Error(`${result.code}: ${result.message}`);
    return result;
  }

  async createDemo(): Promise<{ matterId: string; projection: ActorMatterProjection; emittedEventIds: string[] }> {
    const matter = this.resetDemo();
    const matterId = matter.id;
    await this.command(matterId, PILOT_ACTOR_TOKENS.system, "CONFIRM_PAYMENT", { reference: "test-payment-confirmed" });
    await this.command(matterId, PILOT_ACTOR_TOKENS.buyer, "CONFIRM_BUYER_AUTHORITY");
    await this.command(matterId, PILOT_ACTOR_TOKENS.buyer, "INVITE_COUNTERPARTY");
    await this.command(matterId, PILOT_ACTOR_TOKENS.counterparty, "ACCEPT_INVITATION");
    await this.command(matterId, PILOT_ACTOR_TOKENS.system, "LOCK_DOCUMENT_VERSION");
    return {
      matterId,
      projection: publicProjection(this.matter(matterId)),
      emittedEventIds: this.repository.events(matterId).map((event) => event.eventId),
    };
  }

  async advanceDemo(matterId: string, stage: "contract" | "scenarios" | "expectations" | "divergence" | "retest") {
    const previousEventCount = this.repository.events(matterId).length;
    let matter = this.matter(matterId);
    if (stage === "contract" && matter.status === "DOCUMENT_VERSION_LOCKED") {
      await this.command(matterId, PILOT_ACTOR_TOKENS.counsel, "SELECT_CLAUSES");
    }
    matter = this.matter(matterId);
    if (stage === "scenarios" && matter.status === "CLAUSES_SELECTED") {
      await this.command(matterId, PILOT_ACTOR_TOKENS.counsel, "APPROVE_SCENARIOS");
    }
    matter = this.matter(matterId);
    if (stage === "expectations" && matter.status === "SCENARIOS_APPROVED") {
      for (const scenario of matter.scenarios.filter((candidate) => candidate.approved)) {
        for (const side of ["buyer", "counterparty"] as const) {
          await this.command(matterId, PILOT_ACTOR_TOKENS[side], "SUBMIT_RESPONSE", {
            scenarioVersionId: scenario.id,
            originalResponse: PILOT_RESPONSES[scenario.scenarioId][side],
          });
        }
      }
      matter = this.matter(matterId);
      for (const response of matter.responses) {
        await this.command(matterId, PILOT_ACTOR_TOKENS.system, "PROPOSE_NORMALISATION", {
          responseId: response.id,
          sealedDigest: response.sealedDigest,
        });
      }
      matter = this.matter(matterId);
      for (const proposal of matter.normalisationProposals) {
        const response = matter.responses.find((candidate) => candidate.id === proposal.responseId)!;
        const scenario = matter.scenarios.find((candidate) => candidate.id === response.scenarioVersionId)!;
        const responseActor = matter.actors.find((candidate) => candidate.id === response.actorId)!;
        const side = responseActor.role as "buyer" | "counterparty";
        await this.command(matterId, PILOT_ACTOR_TOKENS[side], "CONFIRM_NORMALISATION", {
          proposalId: proposal.id,
          confirmedMeaning: PILOT_NORMALISATIONS[scenario.scenarioId][side].confirmed,
          sealedDigest: response.sealedDigest,
        });
      }
    }
    matter = this.matter(matterId);
    if (stage === "divergence" && matter.status === "NORMALISATIONS_CONFIRMED") {
      await this.command(matterId, PILOT_ACTOR_TOKENS.buyer, "AUTHORISE_REVEAL");
      await this.command(matterId, PILOT_ACTOR_TOKENS.counterparty, "AUTHORISE_REVEAL");
      await this.command(matterId, PILOT_ACTOR_TOKENS.system, "CREATE_SYMMETRIC_REVEAL");
      matter = this.matter(matterId);
      for (const scenario of matter.scenarios) {
        await this.command(matterId, PILOT_ACTOR_TOKENS.system, "PROPOSE_COMPARISON", { scenarioVersionId: scenario.id });
      }
      await this.command(matterId, PILOT_ACTOR_TOKENS.counsel, "CONFIRM_CLASSIFICATIONS");
    }
    matter = this.matter(matterId);
    if (stage === "retest" && matter.status === "DIVERGENCES_CLASSIFIED") {
      await this.command(matterId, PILOT_ACTOR_TOKENS.counsel, "DRAFT_REVISION", { revisionNumber: 1 });
      matter = this.matter(matterId);
      await this.command(matterId, PILOT_ACTOR_TOKENS.system, "RETEST_REVISION", { revisionId: matter.revisions.at(-1)!.id });
      await this.command(matterId, PILOT_ACTOR_TOKENS.counsel, "DRAFT_REVISION", { revisionNumber: 2 });
      matter = this.matter(matterId);
      await this.command(matterId, PILOT_ACTOR_TOKENS.system, "RETEST_REVISION", { revisionId: matter.revisions.at(-1)!.id });
      await this.command(matterId, PILOT_ACTOR_TOKENS.counsel, "APPROVE_REVISION");
      await this.command(matterId, PILOT_ACTOR_TOKENS.buyer, "ACKNOWLEDGE_RECORD");
      await this.command(matterId, PILOT_ACTOR_TOKENS.counterparty, "ACKNOWLEDGE_RECORD");
      await this.command(matterId, PILOT_ACTOR_TOKENS.system, "CLOSE_MATTER");
    }
    return {
      projection: publicProjection(this.matter(matterId)),
      emittedEventIds: this.repository.events(matterId).slice(previousEventCount).map((event) => event.eventId),
    };
  }

  projection(matterId: string, actorToken: string): ActorMatterProjection | undefined {
    const matter = this.matter(matterId);
    const actor = matter.actors.find((candidate) => candidate.tokenDigest === digest(actorToken));
    return actor ? projectMatterForActor(matter, actor) : undefined;
  }

  review(matterId: string): PilotReviewProjection {
    const events = this.repository.events(matterId);
    const matter = replayMatter(events);
    const actors = Object.fromEntries(matter.actors.map((actor) => [actor.role, actor]));
    const safeEvents = events.map(({ payload, ...event }) => {
      const state = payload.state as PilotMatter;
      return { ...event, payload: { status: state.status, snapshotDigest: digest(state) } };
    });
    const eventReplay = { eventCount: events.length, replayDigest: matter.replayDigest, exactMatch: digest(events.map((event) => event.eventDigest)) === matter.replayDigest };
    const buyerProjection = projectMatterForActor(matter, actors.buyer);
    const counterpartyProjection = projectMatterForActor(matter, actors.counterparty);
    const reviewerProjection = projectMatterForActor(matter, actors.reviewer);
    const summary = (projection: ActorMatterProjection) => ({
      viewerRole: projection.viewerRole as "buyer" | "counterparty" | "reviewer",
      ownResponseCount: projection.ownResponses.length,
      sharedResponseCount: projection.sharedResponses.length,
      confirmedNormalisationCount: projection.confirmedNormalisations.length,
      visibleResponseDigests: projection.responseStatuses.map((response) => response.digest),
    });
    return {
      matter: { ...matter, responses: [], normalisationProposals: [], confirmedNormalisations: matter.sharedReleaseId ? matter.confirmedNormalisations : [] },
      events: safeEvents,
      reviewerProjection,
      roleProjections: {
        buyer: summary(buyerProjection),
        counterparty: summary(counterpartyProjection),
        reviewer: summary(reviewerProjection),
      },
      dependencies: matter.dependencies,
      invalidations: matter.invalidations,
      executionEnvelopes: matter.executionEnvelopes,
      guardOutcomes: this.repository.guardOutcomes(matterId),
      eventReplay,
      evaluation: evaluatePilotMatter(matter, { replayDigestExact: eventReplay.exactMatch }),
    };
  }

  record(matterId: string) {
    const matter = this.matter(matterId);
    if (matter.status !== "MATTER_CLOSED") return undefined;
    return {
      matterId: matter.id,
      closedStatus: matter.status,
      synthetic: true,
      legalStatus: matter.legalStatus,
      sharedReleaseId: matter.sharedReleaseId,
      classifications: matter.classifications,
      revisions: matter.revisions,
      retests: matter.retests,
      acknowledgments: matter.acknowledgments,
      finalRecordDigest: matter.finalRecordDigest,
      eventReplayDigest: matter.replayDigest,
    };
  }
}

let runtime: PilotRuntime | undefined;

export function getPilotRuntime(): PilotRuntime {
  runtime ??= new PilotRuntime();
  return runtime;
}

export function resetPilotRuntimeForTests() { runtime = undefined; }

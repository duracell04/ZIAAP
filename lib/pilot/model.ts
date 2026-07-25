import { Output, generateText, zodSchema } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { z } from "zod";
import { digest } from "@/lib/pilot/digest";
import {
  PILOT_CLASSIFICATIONS,
  PILOT_NORMALISATIONS,
  REVISION_FIXTURES,
} from "@/lib/pilot/fixture";
import {
  classificationSchema,
  materialityScoresSchema,
  type ExecutionEnvelope,
  type ScenarioClassification,
} from "@/lib/pilot/schemas";

export type ModelContext = {
  executionId: string;
  now: string;
  inputDigests: string[];
};

export type ModelResult<T> = { value: T; envelope: ExecutionEnvelope };

const scenarioProposalOutputSchema = z.object({
  title: z.string().min(1),
  facts: z.string().min(1),
  question: z.string().min(1),
});
const normalisationOutputSchema = z.object({ meaning: z.string().min(1) });
const comparisonOutputSchema = z.object({ classification: classificationSchema, rationale: z.string().min(1) });
const dependencyChallengeOutputSchema = z.object({ dependencyIds: z.array(z.string()), rationale: z.string().min(1) });
const draftingOutputSchema = z.object({ text: z.string().min(1), rationale: z.string().min(1) });

export interface PilotModelAdapter {
  readonly adapterName: string;
  proposeScenario(input: { clauseText: string }, context: ModelContext): Promise<ModelResult<z.infer<typeof scenarioProposalOutputSchema>>>;
  suggestMateriality(input: { scenario: string }, context: ModelContext): Promise<ModelResult<z.infer<typeof materialityScoresSchema>>>;
  normaliseResponse(input: { scenarioId: string; side: "buyer" | "counterparty"; response: string }, context: ModelContext): Promise<ModelResult<{ meaning: string }>>;
  compareSemantics(input: { scenarioId: string; meanings: [string, string] }, context: ModelContext): Promise<ModelResult<{ classification: ScenarioClassification; rationale: string }>>;
  challengeDependencies(input: { revisionNumber: number; text: string }, context: ModelContext): Promise<ModelResult<{ dependencyIds: string[]; rationale: string }>>;
  suggestDraft(input: { revisionNumber: number; divergence: string }, context: ModelContext): Promise<ModelResult<{ text: string; rationale: string }>>;
}

type Purpose = ExecutionEnvelope["purpose"];

function fixtureEnvelope(
  purpose: Purpose,
  value: unknown,
  context: ModelContext,
  adapter = "FixtureModelAdapter",
  status: ExecutionEnvelope["executionStatus"] = "fixture_verified",
): ExecutionEnvelope {
  return {
    id: context.executionId,
    adapter,
    provider: adapter === "FixtureModelAdapter" ? "internal_fixture" : "mock_local_contract",
    modelSnapshot: adapter === "FixtureModelAdapter" ? "pilot-01-fixture-v1" : "local-model-contract-v0",
    promptVersion: `pilot-01-${purpose}-v1`,
    schemaVersion: "c0.5-v1",
    parameters: { temperature: 0 },
    inputDigests: context.inputDigests,
    outputDigest: digest(value),
    purpose,
    dataBoundary: "synthetic_only",
    trainingUsePolicy: "prohibited",
    startedAt: context.now,
    completedAt: context.now,
    executionStatus: status,
  };
}

export class FixtureModelAdapter implements PilotModelAdapter {
  readonly adapterName: string = "FixtureModelAdapter";

  async proposeScenario(_input: { clauseText: string }, context: ModelContext) {
    const value = { title: "Fixture scenario", facts: "Synthetic facts only.", question: "What operational outcome follows?" };
    return { value, envelope: fixtureEnvelope("scenario_proposal", value, context) };
  }

  async suggestMateriality(_input: { scenario: string }, context: ModelContext) {
    const value = { economicImpact: 3, interpretiveUncertainty: 3, operationalLikelihood: 3, downsideAsymmetry: 3, reconstructionDifficulty: 3 };
    return { value, envelope: fixtureEnvelope("materiality_suggestion", value, context) };
  }

  async normaliseResponse(
    input: { scenarioId: string; side: "buyer" | "counterparty"; response: string },
    context: ModelContext,
  ) {
    const fixture = PILOT_NORMALISATIONS[input.scenarioId]?.[input.side];
    if (!fixture) throw new Error(`No fixture normalisation for ${input.scenarioId}/${input.side}`);
    const value = { meaning: fixture.proposed };
    return { value, envelope: fixtureEnvelope("response_normalisation", value, context) };
  }

  async compareSemantics(
    input: { scenarioId: string; meanings: [string, string] },
    context: ModelContext,
  ) {
    const classification = PILOT_CLASSIFICATIONS[input.scenarioId];
    if (!classification) throw new Error(`No fixture classification for ${input.scenarioId}`);
    const value = {
      classification,
      rationale: classification === "DIVERGENT"
        ? "The independently confirmed meanings produce different acceptance and payment outcomes."
        : `The seeded evidence supports ${classification.toLowerCase().replaceAll("_", " ")}.`,
    };
    return { value, envelope: fixtureEnvelope("semantic_comparison", value, context) };
  }

  async challengeDependencies(input: { revisionNumber: number; text: string }, context: ModelContext) {
    const fixture = REVISION_FIXTURES.find((revision) => revision.revisionNumber === input.revisionNumber);
    if (!fixture) throw new Error(`No fixture dependency challenge for revision ${input.revisionNumber}`);
    const value = {
      dependencyIds: [...fixture.unresolvedDependencyIds],
      rationale: fixture.outcome,
    };
    return { value, envelope: fixtureEnvelope("dependency_challenge", value, context) };
  }

  async suggestDraft(input: { revisionNumber: number; divergence: string }, context: ModelContext) {
    const fixture = REVISION_FIXTURES.find((revision) => revision.revisionNumber === input.revisionNumber);
    if (!fixture) throw new Error(`No fixture draft for revision ${input.revisionNumber}`);
    const value = { text: fixture.text, rationale: fixture.outcome };
    return { value, envelope: fixtureEnvelope("drafting_suggestion", value, context) };
  }
}

export class MockLocalPrivateModelAdapter extends FixtureModelAdapter {
  override readonly adapterName = "MockLocalPrivateModelAdapter";

  private asMock<T>(result: ModelResult<T>): ModelResult<T> {
    return {
      ...result,
      envelope: fixtureEnvelope(result.envelope.purpose, result.value, {
        executionId: result.envelope.id,
        now: result.envelope.startedAt,
        inputDigests: result.envelope.inputDigests,
      }, this.adapterName, "mock_contract_only"),
    };
  }

  override async proposeScenario(input: { clauseText: string }, context: ModelContext) { return this.asMock(await super.proposeScenario(input, context)); }
  override async suggestMateriality(input: { scenario: string }, context: ModelContext) { return this.asMock(await super.suggestMateriality(input, context)); }
  override async normaliseResponse(input: { scenarioId: string; side: "buyer" | "counterparty"; response: string }, context: ModelContext) { return this.asMock(await super.normaliseResponse(input, context)); }
  override async compareSemantics(input: { scenarioId: string; meanings: [string, string] }, context: ModelContext) { return this.asMock(await super.compareSemantics(input, context)); }
  override async challengeDependencies(input: { revisionNumber: number; text: string }, context: ModelContext) { return this.asMock(await super.challengeDependencies(input, context)); }
  override async suggestDraft(input: { revisionNumber: number; divergence: string }, context: ModelContext) { return this.asMock(await super.suggestDraft(input, context)); }
}

export class AiSdkHostedModelAdapter implements PilotModelAdapter {
  readonly adapterName = "AiSdkHostedModelAdapter";

  private async execute<T>(purpose: Purpose, schema: z.ZodType<T>, input: unknown, context: ModelContext): Promise<ModelResult<T>> {
    if (process.env.ZIAAP_PILOT_HOSTED_MODEL_ENABLED !== "true") {
      throw new Error("Hosted pilot model execution is disabled; no fixture fallback is permitted.");
    }
    if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is required for hosted pilot model execution.");
    const modelSnapshot = process.env.ZIAAP_PILOT_HOSTED_MODEL ?? "gpt-5-mini";
    const provider = createOpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const prompt = [
      "You are operating only on internally authored synthetic systems-integration contract material.",
      "Return the requested structured object. Do not make a legal decision or mutate workflow state.",
      JSON.stringify(input),
    ].join("\n\n");
    const result = await generateText({
      model: provider(modelSnapshot),
      output: Output.object({ schema: zodSchema(schema) }),
      prompt,
      temperature: 0,
    });
    const value = result.output;
    const now = new Date().toISOString();
    return {
      value,
      envelope: {
        id: context.executionId,
        adapter: this.adapterName,
        provider: "openai_via_ai_sdk",
        modelSnapshot,
        promptVersion: `pilot-01-${purpose}-v1`,
        schemaVersion: "c0.5-v1",
        parameters: { temperature: 0 },
        inputDigests: context.inputDigests,
        outputDigest: digest(value),
        purpose,
        dataBoundary: "synthetic_only",
        trainingUsePolicy: "prohibited",
        startedAt: context.now,
        completedAt: now,
        executionStatus: "executed_unverified",
      },
    };
  }

  proposeScenario(input: { clauseText: string }, context: ModelContext) { return this.execute("scenario_proposal", scenarioProposalOutputSchema, input, context); }
  suggestMateriality(input: { scenario: string }, context: ModelContext) { return this.execute("materiality_suggestion", materialityScoresSchema, input, context); }
  normaliseResponse(input: { scenarioId: string; side: "buyer" | "counterparty"; response: string }, context: ModelContext) { return this.execute("response_normalisation", normalisationOutputSchema, input, context); }
  compareSemantics(input: { scenarioId: string; meanings: [string, string] }, context: ModelContext) { return this.execute("semantic_comparison", comparisonOutputSchema, input, context); }
  challengeDependencies(input: { revisionNumber: number; text: string }, context: ModelContext) { return this.execute("dependency_challenge", dependencyChallengeOutputSchema, input, context); }
  suggestDraft(input: { revisionNumber: number; divergence: string }, context: ModelContext) { return this.execute("drafting_suggestion", draftingOutputSchema, input, context); }
}

import { z } from "zod";
import { pilotFailure, pilotJson } from "@/lib/pilot/http";
import { getPilotRuntime } from "@/lib/pilot/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({ stage: z.enum(["contract", "scenarios", "expectations", "divergence", "retest"]) });

export async function POST(request: Request, context: { params: Promise<{ matterId: string }> }) {
  const { matterId } = await context.params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return pilotFailure("INVALID_COMMAND", "A valid buyer-demo stage is required.");
  try {
    const advanced = await getPilotRuntime().advanceDemo(matterId, parsed.data.stage);
    const projection = advanced.projection;
    return pilotJson({
      ok: true,
      matterVersion: projection.matterVersion,
      status: projection.status,
      projection,
      emittedEventIds: advanced.emittedEventIds,
    });
  } catch (error) {
    return pilotFailure("INVALID_COMMAND", error instanceof Error ? error.message : "Unable to advance the synthetic matter.", 0, 500);
  }
}

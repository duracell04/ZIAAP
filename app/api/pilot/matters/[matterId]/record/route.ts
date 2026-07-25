import { pilotFailure, pilotJson } from "@/lib/pilot/http";
import { getPilotRuntime } from "@/lib/pilot/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ matterId: string }> }) {
  const { matterId } = await context.params;
  try {
    const runtimeService = getPilotRuntime();
    const matter = runtimeService.matter(matterId);
    const record = runtimeService.record(matterId);
    if (!record) return pilotFailure("OUT_OF_ORDER_COMMAND", "The event-derived acknowledgment package is available only after matter closure.", matter.matterVersion, 409);
    return pilotJson({
      ok: true,
      matterVersion: matter.matterVersion,
      status: matter.status,
      projection: runtimeService.review(matterId).reviewerProjection,
      emittedEventIds: [],
      record,
    });
  } catch (error) {
    return pilotFailure("STALE_DEPENDENCY", error instanceof Error ? error.message : "Matter not found.", 0, 404);
  }
}

import { pilotFailure, pilotJson } from "@/lib/pilot/http";
import { getPilotRuntime } from "@/lib/pilot/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ matterId: string }> }) {
  const { matterId } = await context.params;
  try {
    const review = getPilotRuntime().review(matterId);
    return pilotJson({
      ok: true,
      matterVersion: review.matter.matterVersion,
      status: review.matter.status,
      projection: review.reviewerProjection,
      emittedEventIds: [],
      review,
    });
  } catch (error) {
    return pilotFailure("STALE_DEPENDENCY", error instanceof Error ? error.message : "Matter not found.", 0, 404);
  }
}

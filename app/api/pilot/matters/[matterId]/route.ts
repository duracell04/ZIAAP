import { pilotFailure, pilotJson } from "@/lib/pilot/http";
import { getPilotRuntime } from "@/lib/pilot/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ matterId: string }> }) {
  const { matterId } = await context.params;
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return pilotFailure("UNAUTHORISED_ACTOR", "A synthetic actor bearer token is required.", 0, 401);
  try {
    const projection = getPilotRuntime().projection(matterId, token);
    if (!projection) return pilotFailure("UNAUTHORISED_ACTOR", "Actor token is not recognised.", 0, 403);
    return pilotJson({ ok: true, matterVersion: projection.matterVersion, status: projection.status, projection, emittedEventIds: [] });
  } catch (error) {
    return pilotFailure("STALE_DEPENDENCY", error instanceof Error ? error.message : "Matter not found.", 0, 404);
  }
}

import { pilotFailure, pilotJson, statusForFailure } from "@/lib/pilot/http";
import { getPilotRuntime } from "@/lib/pilot/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ matterId: string }> }) {
  const { matterId } = await context.params;
  const body = await request.json().catch(() => null);
  try {
    const result = await getPilotRuntime().dispatch(matterId, body);
    return result.ok ? pilotJson(result) : pilotJson(result, statusForFailure(result.code));
  } catch (error) {
    return pilotFailure("STALE_DEPENDENCY", error instanceof Error ? error.message : "Matter not found.", 0, 404);
  }
}

import { pilotFailure, pilotJson } from "@/lib/pilot/http";
import { getPilotRuntime } from "@/lib/pilot/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const created = await getPilotRuntime().createDemo();
    return pilotJson({
      ok: true,
      matterVersion: created.projection.matterVersion,
      status: created.projection.status,
      projection: created.projection,
      emittedEventIds: created.emittedEventIds,
      matterId: created.matterId,
    });
  } catch (error) {
    return pilotFailure("INVALID_COMMAND", error instanceof Error ? error.message : "Unable to create the synthetic matter.", 0, 500);
  }
}

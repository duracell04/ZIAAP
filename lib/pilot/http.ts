import type { CommandFailure, PilotMatterStatus } from "@/lib/pilot/schemas";

export const PILOT_NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  Pragma: "no-cache",
} as const;

export function pilotJson(body: unknown, status = 200) {
  return Response.json(body, { status, headers: PILOT_NO_STORE_HEADERS });
}

export function pilotFailure(
  code: CommandFailure["code"],
  message: string,
  matterVersion = 0,
  status = 400,
) {
  return pilotJson({ ok: false, matterVersion, code, message } satisfies CommandFailure, status);
}

export function statusForFailure(code: CommandFailure["code"]): number {
  if (code === "UNAUTHORISED_ACTOR") return 403;
  if (code === "STALE_MATTER_VERSION" || code === "STALE_DEPENDENCY") return 409;
  if (code === "TERMINAL_MATTER") return 410;
  return 400;
}

export function isPilotMatterStatus(value: unknown): value is PilotMatterStatus {
  return typeof value === "string";
}

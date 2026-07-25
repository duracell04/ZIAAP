import { beforeEach, describe, expect, it } from "vitest";
import { POST as createDemo } from "@/app/api/pilot/demo/route";
import { POST as advanceDemo } from "@/app/api/pilot/demo/[matterId]/advance/route";
import { GET as getMatter } from "@/app/api/pilot/matters/[matterId]/route";
import { POST as postCommand } from "@/app/api/pilot/matters/[matterId]/commands/route";
import { GET as getReview } from "@/app/api/pilot/matters/[matterId]/review/route";
import { GET as getRecord } from "@/app/api/pilot/matters/[matterId]/record/route";
import { PILOT_ACTOR_TOKENS, PILOT_RESPONSES } from "@/lib/pilot/fixture";
import { resetPilotRuntimeForTests } from "@/lib/pilot/runtime";

const context = (matterId: string) => ({ params: Promise.resolve({ matterId }) });
const jsonRequest = (path: string, method: "POST" | "GET", body?: unknown, token?: string) => new Request(`http://localhost${path}`, {
  method,
  headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: body ? JSON.stringify(body) : undefined,
});

describe("C0.5 pilot Route Handlers", () => {
  beforeEach(() => resetPilotRuntimeForTests());

  it("creates an uncached preflight matter and returns token-filtered actor views", async () => {
    const created = await createDemo();
    const payload = await created.json();
    expect(created.status).toBe(200);
    expect(created.headers.get("cache-control")).toContain("no-store");
    expect(payload).toMatchObject({ ok: true, matterId: "pilot-c05-demo", status: "DOCUMENT_VERSION_LOCKED" });

    const unauthorised = await getMatter(jsonRequest(`/api/pilot/matters/${payload.matterId}`, "GET"), context(payload.matterId));
    expect(unauthorised.status).toBe(401);
    const buyer = await getMatter(jsonRequest(`/api/pilot/matters/${payload.matterId}`, "GET", undefined, PILOT_ACTOR_TOKENS.buyer), context(payload.matterId));
    expect(buyer.status).toBe(200);
    expect((await buyer.json()).projection.viewerRole).toBe("buyer");
  });

  it("validates commands, concurrency and no-cache response behaviour", async () => {
    const created = await createDemo();
    const { matterId, matterVersion } = await created.json();
    const invalid = await postCommand(jsonRequest(`/api/pilot/matters/${matterId}/commands`, "POST", { bad: true }), context(matterId));
    expect(invalid.status).toBe(400);
    expect(invalid.headers.get("cache-control")).toContain("no-store");

    const stale = await postCommand(jsonRequest(`/api/pilot/matters/${matterId}/commands`, "POST", {
      commandId: "route-stale", expectedMatterVersion: matterVersion - 1,
      actorToken: PILOT_ACTOR_TOKENS.counsel, kind: "SELECT_CLAUSES", payload: {},
    }), context(matterId));
    expect(stale.status).toBe(409);
    expect((await stale.json()).code).toBe("STALE_MATTER_VERSION");
  });

  it("does not expose raw party content in review metadata before reveal", async () => {
    const created = await createDemo();
    const { matterId } = await created.json();
    for (const stage of ["contract", "scenarios", "expectations"]) {
      const response = await advanceDemo(jsonRequest(`/api/pilot/demo/${matterId}/advance`, "POST", { stage }), context(matterId));
      expect(response.status).toBe(200);
    }
    const response = await getReview(jsonRequest(`/api/pilot/matters/${matterId}/review`, "GET"), context(matterId));
    const text = await response.text();
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(text).not.toContain(PILOT_RESPONSES.S01.buyer);
    const payload = JSON.parse(text);
    expect(payload.review.roleProjections.reviewer.sharedResponseCount).toBe(0);
    expect(payload.review.roleProjections.buyer.ownResponseCount).toBe(5);
  });

  it("withholds the final record until closure, then returns the non-binding package", async () => {
    const created = await createDemo();
    const { matterId } = await created.json();
    const early = await getRecord(jsonRequest(`/api/pilot/matters/${matterId}/record`, "GET"), context(matterId));
    expect(early.status).toBe(409);
    for (const stage of ["contract", "scenarios", "expectations", "divergence", "retest"]) {
      const response = await advanceDemo(jsonRequest(`/api/pilot/demo/${matterId}/advance`, "POST", { stage }), context(matterId));
      expect(response.status).toBe(200);
    }
    const closed = await getRecord(jsonRequest(`/api/pilot/matters/${matterId}/record`, "GET"), context(matterId));
    const payload = await closed.json();
    expect(closed.status).toBe(200);
    expect(payload.record).toMatchObject({ closedStatus: "MATTER_CLOSED", synthetic: true, legalStatus: { legalEffect: "none" } });
    expect(payload.record.acknowledgments).toHaveLength(2);
  });
});

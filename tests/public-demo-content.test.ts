import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const obsoleteFeedbackAddress = ["enriquegeorg.zbinden", ["slta", "ch"].join(".")].join("@");
const correctedFeedbackAddress = "enriquegeorg.zbinden@swisslegaltech.ch";
const nakedFeedbackEndpoint = `https://formsubmit.co/${correctedFeedbackAddress}`;
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("C0.5 public and reviewer surfaces", () => {
  it("publishes five buyer screens, reviewer mode, feedback, and the deferred reference", () => {
    for (const path of [
      "app/demo/page.tsx", "app/demo/[stage]/page.tsx", "app/demo/reviewer/page.tsx",
      "app/feedback/page.tsx", "app/reference/page.tsx",
    ]) expect(existsSync(resolve(root, path)), path).toBe(true);
    expect(read("lib/pilot/public.ts")).toContain('["contract", "scenarios", "expectations", "divergence", "retest"]');
    expect(read("app/demo/[stage]/page.tsx")).toContain('redirect("/demo")');
    expect(read("app/reference/page.tsx")).toContain("DemoWorkspace");
  });

  it("uses the authoritative pilot APIs and explicitly discards legacy session state", () => {
    const provider = read("components/minimal-demo-provider.tsx");
    expect(provider).toContain('fetch("/api/pilot/demo"');
    expect(provider).toContain("/api/pilot/demo/${matterId}/advance");
    expect(provider).toContain('cache: "no-store"');
    expect(provider).toContain('window.sessionStorage.removeItem("ziaap:minimal-demo:v1")');
    expect(provider).not.toContain("sessionStorage.setItem");
    expect(provider).not.toContain("MinimalDemoState");
  });

  it("leads with one divergence, counsel revision, retesting, and the Zero Instance process change", () => {
    const opening = read("components/minimal-demo-opening.tsx");
    const stage = read("components/minimal-demo-stage.tsx");
    expect(opening).toContain("A new pre-contract stage");
    expect(opening).toContain("bilateral outcome testing");
    expect(opening).toContain("See one divergence and its fix");
    expect(stage).toContain("The same clause produces two different payment outcomes");
    expect(stage).toContain("The first draft is intentionally incomplete");
    expect(stage).toContain("legalEffect: none");
  });

  it("keeps synthetic, workflow-sealed, human-control and pending-evidence limits visible", () => {
    const opening = read("components/minimal-demo-opening.tsx");
    const stage = read("components/minimal-demo-stage.tsx");
    const reviewer = read("components/pilot-reviewer.tsx");
    const language = read("lib/product-language.ts");
    expect(language).toContain("Workflow-sealed, not encrypted");
    expect(stage).toContain("it is not an encryption or identity claim");
    expect(stage).toContain("pending expert review");
    expect(opening).toContain("Counsel controls drafting and approval");
    expect(reviewer).toContain("Genuine blinded lawyer review and named expert scenario approval remain pending");
  });

  it("uses progressive disclosure and separates reviewer evidence from the buyer story", () => {
    const shell = read("components/minimal-demo-shell.tsx");
    const stage = read("components/minimal-demo-stage.tsx");
    const reviewer = read("components/pilot-reviewer.tsx");
    expect(shell).toContain('aria-label="Public demonstration progress"');
    expect(shell).toContain('aria-current={active ? "step" : undefined}');
    expect(shell).toContain('href="/demo/reviewer"');
    expect(stage.match(/<details className="minimal-technical-details">/g)).toHaveLength(3);
    expect(reviewer).toContain("Role-filtered projections");
    expect(reviewer).toContain("Immutable event sequence");
    expect(reviewer).toContain("Predeclared scoring");
  });

  it("provides responsive buyer and reviewer layouts", () => {
    const styles = read("app/globals.css");
    expect(styles).toContain("@media (max-width: 620px)");
    expect(styles).toMatch(/\.minimal-stepper\s*\{\s*grid-template-columns: repeat\(5, minmax\(0, 1fr\)\);/);
    expect(styles).toContain(".pilot-party-columns");
    expect(styles).toContain(".pilot-reviewer-columns");
    expect(styles).toContain(".pilot-check-grid");
  });

  it("retains the bounded FormSubmit feedback pilot and disclosure", () => {
    const feedback = read("components/minimal-feedback.tsx");
    const governance = read("docs/product/feedback-pilot-governance.md");
    expect(feedback).toContain('method="POST"');
    expect(feedback).toContain("https://formsubmit.co/27b2603104675fc200cb5588be264702");
    expect(feedback).not.toContain(nakedFeedbackEndpoint);
    expect(feedback).toContain(`mailto:${correctedFeedbackAddress}`);
    expect(feedback).not.toContain(obsoleteFeedbackAddress);
    expect(feedback).toContain('name="consent" value="yes" required');
    expect(governance).toContain("FormSubmit, operated by Devro LABS");
    expect(governance).toContain("must not submit confidential case information");
  });
});

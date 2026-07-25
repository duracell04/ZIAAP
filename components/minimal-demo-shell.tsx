"use client";

import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, LockKeyhole, RotateCcw, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMinimalDemo } from "@/components/minimal-demo-provider";
import { canVisitPilotStage, isPilotStageComplete, type PilotDemoStageId } from "@/lib/pilot/public";
import { PUBLIC_DEMO_DISCLAIMER, PUBLIC_DEMO_STEPS, ZIAAP_TAGLINE } from "@/lib/product-language";

type MinimalDemoShellProps = {
  children: ReactNode;
  currentStep: PilotDemoStageId;
  eyebrow: string;
  title: string;
  introduction: string;
  businessValue: string;
};

export function MinimalDemoShell({ children, currentStep, eyebrow, title, introduction, businessValue }: MinimalDemoShellProps) {
  const { projection, busy, error, reset } = useMinimalDemo();
  const router = useRouter();

  useEffect(() => {
    if (!busy && projection && !canVisitPilotStage(projection.status, currentStep)) router.replace("/demo");
  }, [busy, currentStep, projection, router]);

  async function resetDemo() {
    if (await reset()) router.push("/demo");
  }

  if (!projection) {
    return (
      <main className="minimal-loading" aria-live="polite">
        <span>ZIAAP</span>
        <p>{error ?? "Creating the resettable synthetic matter…"}</p>
        {error ? <Button onClick={() => void reset()}>Try again</Button> : null}
      </main>
    );
  }

  const currentStepDefinition = PUBLIC_DEMO_STEPS.find((step) => step.id === currentStep)!;

  return (
    <main className="minimal-app">
      <header className="minimal-topbar">
        <Link className="minimal-wordmark" href="/demo" aria-label="ZIAAP public demonstration opening">
          <span>Z</span>
          <div><strong>ZIAAP</strong><small>{ZIAAP_TAGLINE}</small></div>
        </Link>
        <div className="minimal-role"><Scale size={15} /><span>Counsel-led buyer walkthrough</span></div>
        <Link className="minimal-reviewer-link" href="/demo/reviewer">Reviewer mode</Link>
      </header>

      <div className="minimal-disclaimer" role="note">{PUBLIC_DEMO_DISCLAIMER}</div>

      <nav className="minimal-stepper" aria-label="Public demonstration progress">
        {PUBLIC_DEMO_STEPS.map((step, index) => {
          const id = step.id as PilotDemoStageId;
          const accessible = canVisitPilotStage(projection.status, id);
          const active = id === currentStep;
          const completed = isPilotStageComplete(projection.status, id);
          const content = <><span>{completed ? <Check size={13} /> : accessible ? index + 1 : <LockKeyhole size={12} />}</span><strong>{step.label}</strong></>;
          return accessible ? (
            <Link aria-current={active ? "step" : undefined} className={active ? "active" : completed ? "completed" : ""} href={`/demo/${id}`} key={id}>{content}</Link>
          ) : <span aria-disabled="true" className="locked" key={id}>{content}</span>;
        })}
      </nav>

      <section className="minimal-stage">
        <header className="minimal-stage-intro">
          <small>{currentStepDefinition.contextLabel}</small><small>{currentStepDefinition.statusLabel}</small>
          <span>{eyebrow}</span><h1>{title}</h1><p>{introduction}</p>
        </header>
        <aside className="minimal-business-value"><strong>Why this matters</strong><p>{businessValue}</p></aside>
        {error ? <div className="pilot-error" role="alert"><strong>Protocol request failed</strong><span>{error}</span></div> : null}
        {children}
      </section>

      <footer className="minimal-footer">
        <span>Step {PUBLIC_DEMO_STEPS.findIndex((step) => step.id === currentStep) + 1} of 5 · {projection.status.replaceAll("_", " ")}</span>
        <Button variant="ghost" disabled={busy} onClick={() => void resetDemo()}><RotateCcw size={14} /> Restart</Button>
      </footer>
    </main>
  );
}

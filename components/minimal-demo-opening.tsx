"use client";

import { useRouter } from "next/navigation";
import { ArrowRight, Check, FileCheck2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMinimalDemo } from "@/components/minimal-demo-provider";
import {
  CATEGORY_THESIS,
  CURRENT_PRODUCT_DESCRIPTOR,
  PROVISIONAL_PUBLIC_CATEGORY,
  PUBLIC_DEMO_AUTHORITY_LINE,
  PUBLIC_DEMO_DESCRIPTION,
  PUBLIC_DEMO_DISCLAIMER,
  PUBLIC_DEMO_HEADLINE,
  PUBLIC_DEMO_STEPS,
  ZERO_INSTANCE_EXPLAINER,
  ZERO_INSTANCE_VALUE_PROPOSITION,
  ZIAAP_ACRONYM_EXPANSION,
  ZIAAP_TAGLINE,
} from "@/lib/product-language";

export function MinimalDemoOpening() {
  const router = useRouter();
  const { reset, busy, error } = useMinimalDemo();

  async function start() {
    if (await reset()) router.push("/demo/contract");
  }

  return (
    <main className="minimal-opening">
      <header className="minimal-opening-nav">
        <div className="minimal-wordmark"><span>Z</span><div><strong>ZIAAP</strong><small>{ZIAAP_TAGLINE}</small></div></div>
        <span className="minimal-opening-status">Two-minute synthetic walkthrough</span>
      </header>

      <div className="minimal-disclaimer" role="note">{PUBLIC_DEMO_DISCLAIMER}</div>

      <section className="minimal-opening-hero">
        <div>
          <span className="minimal-eyebrow">ZIAAP Contract Alignment · {CURRENT_PRODUCT_DESCRIPTOR}</span>
          <h1>{PUBLIC_DEMO_HEADLINE}</h1>
          <p className="minimal-opening-description">{PUBLIC_DEMO_DESCRIPTION}</p>
          <p className="minimal-aviation-line">{ZERO_INSTANCE_VALUE_PROPOSITION}</p>
          <div className="minimal-arbitration-explainer"><FileCheck2 size={19} /><p>Provisional category: {PROVISIONAL_PUBLIC_CATEGORY}. Long-term thesis: {CATEGORY_THESIS}.</p></div>
          <Button disabled={busy} onClick={() => void start()}>{busy ? "Preparing synthetic matter…" : "See one divergence and its fix"}<ArrowRight size={16} /></Button>
          {error ? <p className="pilot-inline-error" role="alert">{error}</p> : null}
        </div>

        <aside className="minimal-authority-card">
          <ShieldCheck size={22} /><span>Who decides</span><h2>{PUBLIC_DEMO_AUTHORITY_LINE}</h2>
          <ul>
            <li><Check size={14} /> Each party answers before seeing the other.</li>
            <li><Check size={14} /> Each party corrects the AI-normalised meaning.</li>
            <li><Check size={14} /> Reveal is identical and bilateral.</li>
            <li><Check size={14} /> Counsel controls drafting and approval.</li>
          </ul>
        </aside>
      </section>

      <section className="minimal-opening-steps" aria-labelledby="walkthrough-title">
        <div><span className="minimal-eyebrow">A new pre-contract stage</span><h2 id="walkthrough-title">Three clauses → five scenarios → one divergence → clearer drafting → retest.</h2></div>
        <ol>{PUBLIC_DEMO_STEPS.map((step, index) => <li key={step.id}><span>{index + 1}</span><div><small>{step.contextLabel}</small><strong>{step.label}</strong><small>{step.statusLabel}</small></div></li>)}</ol>
      </section>

      <footer className="minimal-opening-footer">
        <div className="pilot-process-contrast" aria-label="Traditional and ZIAAP process comparison">
          <p><strong>Traditional:</strong> draft → review → signature → performance → disagreement becomes visible.</p>
          <p><strong>With ZIAAP:</strong> draft → review → bilateral outcome testing → revision → retest → signature.</p>
        </div>
        <div className="minimal-name-explainer"><p><strong>ZIAAP stands for {ZIAAP_ACRONYM_EXPANSION}.</strong></p><p>{ZERO_INSTANCE_EXPLAINER}</p></div>
      </footer>
    </main>
  );
}

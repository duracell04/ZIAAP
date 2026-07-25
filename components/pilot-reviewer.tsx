"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Check, CircleAlert, RefreshCcw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMinimalDemo } from "@/components/minimal-demo-provider";
import type { PilotReviewProjection } from "@/lib/pilot/runtime";
import { PUBLIC_DEMO_DISCLAIMER, ZIAAP_TAGLINE } from "@/lib/product-language";

type ReviewResponse = { ok: true; review: PilotReviewProjection } | { ok: false; message: string };

export function PilotReviewer() {
  const { matterId, projection, busy } = useMinimalDemo();
  const [review, setReview] = useState<PilotReviewProjection>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!matterId) return;
    setLoading(true); setError(undefined);
    try {
      const response = await fetch(`/api/pilot/matters/${matterId}/review`, { cache: "no-store", signal });
      const payload = await response.json() as ReviewResponse;
      if (!response.ok || !payload.ok) throw new Error(payload.ok ? "Review request failed." : payload.message);
      setReview(payload.review);
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === "AbortError") return;
      setError(caught instanceof Error ? caught.message : "Reviewer evidence could not be loaded.");
    } finally { setLoading(false); }
  }, [matterId]);

  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => void load(controller.signal), 0);
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [load, projection?.matterVersion]);

  if (!review) return <main className="minimal-loading"><span>ZIAAP</span><p>{error ?? "Loading event-derived reviewer evidence…"}</p>{error ? <Button onClick={() => void load()}>Try again</Button> : null}</main>;

  return <main className="pilot-reviewer-page">
    <header className="minimal-topbar">
      <Link className="minimal-wordmark" href="/demo"><span>Z</span><div><strong>ZIAAP</strong><small>{ZIAAP_TAGLINE}</small></div></Link>
      <Link className="minimal-reviewer-link" href="/demo/contract"><ArrowLeft size={13} /> Buyer walkthrough</Link>
    </header>
    <div className="minimal-disclaimer" role="note">{PUBLIC_DEMO_DISCLAIMER}</div>
    <section className="pilot-reviewer-main">
      <header className="pilot-reviewer-heading"><div><span>Reviewer mode · C0.5</span><h1>Protocol evidence, not a product claim.</h1><p>Role projections, transition history, model provenance, dependencies, guards and evaluation output from the same server-authoritative synthetic matter.</p></div><Button variant="ghost" disabled={loading || busy} onClick={() => void load()}><RefreshCcw size={14} /> Refresh</Button></header>
      {error ? <div className="pilot-error" role="alert">{error}</div> : null}

      <div className="pilot-reviewer-kpis">
        <article><span>Status</span><strong>{review.matter.status.replaceAll("_", " ")}</strong></article>
        <article><span>Events</span><strong>{review.eventReplay.eventCount}</strong></article>
        <article><span>Replay</span><strong>{review.eventReplay.exactMatch ? "Exact" : "Mismatch"}</strong></article>
        <article><span>Recommendation</span><strong>NOT READY</strong></article>
      </div>

      <section className="pilot-reviewer-section"><header><div><span>Access controls</span><h2>Role-filtered projections</h2></div><ShieldCheck size={20} /></header><div className="pilot-role-table">
        {(["buyer", "counterparty", "reviewer"] as const).map((role) => { const view = review.roleProjections[role]; return <article key={role}><strong>{role}</strong><span>Own raw: {view.ownResponseCount}</span><span>Shared raw: {view.sharedResponseCount}</span><span>Confirmed meanings: {view.confirmedNormalisationCount}</span></article>; })}
      </div></section>

      <section className="pilot-reviewer-section"><header><div><span>Transition kernel</span><h2>Immutable event sequence</h2></div><small>{review.eventReplay.replayDigest.slice(0, 16)}…</small></header><ol className="pilot-event-list">{review.events.map((event) => <li key={event.eventId}><span>{event.matterVersion}</span><div><strong>{event.kind.replaceAll("_", " ")}</strong><small>{event.actorId} · {event.occurredAt}</small></div><code>{event.eventDigest.slice(0, 12)}</code></li>)}</ol></section>

      <div className="pilot-reviewer-columns">
        <section className="pilot-reviewer-section"><header><div><span>Dependency graph</span><h2>{review.dependencies.length} active edges</h2></div></header><ul>{review.dependencies.slice(-12).map((edge) => <li key={edge.id}><code>{edge.kind}</code><span>{edge.fromId} → {edge.toId}</span></li>)}</ul>{review.invalidations.length ? <p>{review.invalidations.length} invalidation record(s).</p> : <p>No upstream version was changed in the success fixture.</p>}</section>
        <section className="pilot-reviewer-section"><header><div><span>Model boundary</span><h2>{review.executionEnvelopes.length} derived objects</h2></div></header><ul>{review.executionEnvelopes.slice(-12).map((envelope) => <li key={envelope.id}><code>{envelope.purpose}</code><span>{envelope.adapter} · {envelope.executionStatus}</span></li>)}</ul></section>
      </div>

      <section className="pilot-reviewer-section"><header><div><span>Predeclared scoring</span><h2>Synthetic harness {review.evaluation.passed ? "passes" : "fails"}</h2></div>{review.evaluation.passed ? <Check size={20} /> : <CircleAlert size={20} />}</header><div className="pilot-check-grid">{Object.entries(review.evaluation.checks).map(([name, passed]) => <div key={name}><span>{passed ? "✓" : "×"}</span><strong>{name.replace(/([A-Z])/g, " $1")}</strong></div>)}</div><div className="pilot-hold-notice"><strong>{review.evaluation.recommendationText}</strong><p>Scripted conventional review verifies the harness only. Genuine blinded lawyer review and named expert scenario approval remain pending.</p></div></section>

      <section className="pilot-reviewer-section"><header><div><span>Guard audit</span><h2>{review.guardOutcomes.length} command checks</h2></div></header><p>Successful and deliberately rejected attempts are retained in process memory for this resettable run. The public event projection contains status and snapshot digests, not unrevealed raw answers.</p></section>
    </section>
  </main>;
}

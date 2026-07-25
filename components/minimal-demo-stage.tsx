"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, CircleAlert, FileText, LockKeyhole, RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MinimalDemoShell } from "@/components/minimal-demo-shell";
import { useMinimalDemo } from "@/components/minimal-demo-provider";
import { isPilotStageComplete, pilotDemoStageIds, type PilotDemoStageId } from "@/lib/pilot/public";

const copy: Record<PilotDemoStageId, { eyebrow: string; title: string; introduction: string; businessValue: string }> = {
  contract: {
    eyebrow: "The contract",
    title: "Start where ambiguity can change money, scope or time.",
    introduction: "Counsel selects three high-impact clauses from one immutable synthetic MSA and its linked schedules. ZIAAP does not pretend every sentence deserves the same testing effort.",
    businessValue: "Focused testing puts scarce legal attention on operational outcomes with the greatest downside.",
  },
  scenarios: {
    eyebrow: "The scenario set",
    title: "Turn words into five concrete operating decisions.",
    introduction: "AI can widen the scenario space and suggest rankings. The committed set is deterministic and remains pending expert review; the ranking is not legal truth.",
    businessValue: "A concrete situation is easier to answer consistently than an abstract question about whether a clause is acceptable.",
  },
  expectations: {
    eyebrow: "Independent expectations",
    title: "Ask both parties before either can anchor the other.",
    introduction: "Each synthetic party answers all five scenarios privately, then confirms or corrects the AI-normalised meaning. Original words remain separate from the confirmed representation.",
    businessValue: "Independent answers expose outcome-level disagreement that accepted drafting and redlines can leave hidden.",
  },
  divergence: {
    eyebrow: "The reveal",
    title: "The same clause produces two different payment outcomes.",
    introduction: "Only after both parties authorise reveal does one shared release expose the confirmed positions identically. Workflow sealing controls access; it is not an encryption or identity claim.",
    businessValue: "The dispute is still cheap to fix: no live project has yet relied on either interpretation.",
  },
  retest: {
    eyebrow: "Counsel conversion",
    title: "Clearer words are tested, not merely admired.",
    introduction: "Counsel drafts twice. The first revision still leaves payment dependent on a signed certificate; the second aligns acceptance and the payment trigger, then passes the same scenario.",
    businessValue: "Retesting checks whether drafting actually changed the operational result the parties will rely on.",
  },
};

function Action({ stage }: { stage: PilotDemoStageId }) {
  const { projection, busy, advance } = useMinimalDemo();
  const router = useRouter();
  if (!projection) return null;
  const complete = isPilotStageComplete(projection.status, stage);
  const index = pilotDemoStageIds.indexOf(stage);
  const next = pilotDemoStageIds[index + 1];
  const runLabels: Record<PilotDemoStageId, string> = {
    contract: "Lock the three-clause scope",
    scenarios: "Approve the five synthetic tests",
    expectations: "Collect and confirm both parties’ answers",
    divergence: "Authorise one symmetric reveal",
    retest: "Run counsel revision and retest",
  };

  async function act() {
    if (!complete) await advance(stage);
    else if (next) router.push(`/demo/${next}`);
  }

  if (stage === "retest" && complete) {
    return <div className="pilot-final-actions"><Link className="button button-primary" href="/demo/reviewer">Inspect reviewer evidence</Link><Link className="button button-ghost" href="/reference">Deferred I0–I2 reference</Link></div>;
  }
  return <div className="minimal-primary-action"><Button disabled={busy} onClick={() => void act()}>{busy ? "Executing guarded transitions…" : complete ? `Continue to ${next}` : runLabels[stage]}<ArrowRight size={15} /></Button></div>;
}

function ContractStage() {
  const { projection } = useMinimalDemo();
  if (!projection) return null;
  return <>
    <div className="pilot-document-strip">{projection.documents.map((document) => <article key={document.id}><FileText size={16} /><span>{document.documentType.replaceAll("_", " ")}</span><strong>v{document.version}</strong></article>)}</div>
    <div className="pilot-card-grid">{projection.clauses.slice(0, 3).map((clause, index) => <article className="card pilot-clause" key={clause.id}><span>Clause {index + 1}</span><h2>{clause.title}</h2><p>{clause.text}</p><small>{index === 0 ? "Payment and acceptance" : index === 1 ? "Schedule and causation" : "Scope and price"}</small></article>)}</div>
    <details className="minimal-technical-details"><summary>Document hierarchy and limits</summary><p>MSA v12 controls unless a schedule expressly overrides it. SOW v7 and four schedules are immutable synthetic versions with digest-linked dependencies. Selection is a workflow decision, not legal validation.</p></details>
    <Action stage="contract" />
  </>;
}

function ScenarioStage() {
  const { projection } = useMinimalDemo();
  if (!projection) return null;
  return <>
    <div className="pilot-scenario-list">{[...projection.scenarios].sort((a, b) => a.rank - b.rank).map((scenario) => <article className="card" key={scenario.id}><span className="pilot-rank">#{scenario.rank} · score {scenario.materialityScore}</span><div><h2>{scenario.title}</h2><p>{scenario.facts}</p><strong>{scenario.question}</strong></div><small>{scenario.reviewStatus.replaceAll("_", " ")}</small></article>)}</div>
    <details className="minimal-technical-details"><summary>How materiality is ranked</summary><p>Economic impact × interpretive uncertainty × operational likelihood × downside asymmetry × reconstruction difficulty. Each predeclared synthetic factor is scored 1–5; ties break by scenario ID.</p></details>
    <Action stage="scenarios" />
  </>;
}

function ExpectationsStage() {
  const { projection } = useMinimalDemo();
  if (!projection) return null;
  const complete = isPilotStageComplete(projection.status, "expectations");
  return <>
    <div className="pilot-party-columns">
      <article className="card"><LockKeyhole size={19} /><span>Northstar buyer</span><h2>{complete ? "5 responses sealed" : "Waiting to answer"}</h2><p>Cannot see Orbit’s words or confirmed meanings before reveal.</p></article>
      <article className="card"><LockKeyhole size={19} /><span>Orbit supplier</span><h2>{complete ? "5 responses sealed" : "Waiting to answer"}</h2><p>Cannot see Northstar’s words or confirmed meanings before reveal.</p></article>
    </div>
    {complete ? <div className="card pilot-confirmed-summary"><Check size={20} /><div><strong>10 independently confirmed representations</strong><p>One seeded AI normalisation was corrected by the buyer. The original response was preserved rather than overwritten.</p></div></div> : null}
    <details className="minimal-technical-details"><summary>What “sealed” means here</summary><p>Workflow- and access-sealed in a resettable, process-local demonstrator. SHA-256 detects content change; it does not attest identity, runtime, confidentiality, signature validity or legal effect.</p></details>
    <Action stage="expectations" />
  </>;
}

function DivergenceStage() {
  const { projection } = useMinimalDemo();
  if (!projection) return null;
  const complete = isPilotStageComplete(projection.status, "divergence");
  const focal = projection.scenarios.find((scenario) => scenario.scenarioId === "S01");
  const focalResponses = projection.sharedResponses.filter((response) => response.scenarioVersionId === focal?.id);
  const meaningFor = (responseId?: string) => projection.confirmedNormalisations.find((normalisation) => normalisation.responseId === responseId)?.confirmedMeaning;
  return <>
    <article className="card pilot-focal-scenario"><span>Material divergence · rank #{focal?.rank}</span><h2>{focal?.title}</h2><p>{focal?.facts}</p></article>
    {complete ? <>
      <div className="pilot-party-columns">
        <article className="card pilot-position buyer"><span>Northstar expects</span><h2>Accepted; payment due</h2><p>{meaningFor(focalResponses.find((response) => response.actorId.includes("buyer"))?.id)}</p></article>
        <article className="card pilot-position supplier"><span>Orbit expects</span><h2>No certificate; no payment yet</h2><p>{meaningFor(focalResponses.find((response) => response.actorId.includes("counterparty"))?.id)}</p></article>
      </div>
      <div className="pilot-divergence-impact"><CircleAlert size={20} /><div><strong>Operational consequence</strong><p>The parties disagree about both acceptance status and when the milestone-payment period starts. The shared words would govern a live delivery while each side plans around a different result.</p></div></div>
    </> : <div className="card pilot-reveal-locked"><LockKeyhole size={22} /><h2>Positions remain hidden</h2><p>Both synthetic parties must authorise the same release before either position appears.</p></div>}
    <Action stage="divergence" />
  </>;
}

function RetestStage() {
  const { projection } = useMinimalDemo();
  if (!projection) return null;
  const complete = isPilotStageComplete(projection.status, "retest");
  return <>
    {complete ? <div className="pilot-revision-stack">{projection.revisions.map((revision) => {
      const retest = projection.retests.find((candidate) => candidate.revisionId === revision.id);
      return <article className={`card pilot-revision ${retest?.passed ? "pass" : "fail"}`} key={revision.id}><header><span>Counsel revision {revision.revisionNumber}</span><strong>{retest?.passed ? "Retest passed" : "Retest failed"}</strong></header><p>{revision.text}</p><div>{retest?.passed ? <Check size={17} /> : <RefreshCcw size={17} />}<span>{retest?.outcome}</span></div></article>;
    })}</div> : <article className="card pilot-reveal-locked"><RefreshCcw size={22} /><h2>The first draft is intentionally incomplete</h2><p>The same focal scenario will test the acceptance clause and its connected payment schedule twice.</p></article>}
    {complete ? <div className="card pilot-record-summary"><Check size={22} /><div><span>Versioned acknowledgment</span><h2>Aligned focal outcome</h2><p>Two synthetic actor records acknowledge the final digest. Counsel approval remains separate. legalEffect: none.</p></div></div> : null}
    <Action stage="retest" />
  </>;
}

export function MinimalDemoStage({ stage }: { stage: PilotDemoStageId }) {
  const body = stage === "contract" ? <ContractStage /> : stage === "scenarios" ? <ScenarioStage /> : stage === "expectations" ? <ExpectationsStage /> : stage === "divergence" ? <DivergenceStage /> : <RetestStage />;
  return <MinimalDemoShell currentStep={stage} {...copy[stage]}>{body}</MinimalDemoShell>;
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MinimalDemoStage } from "@/components/minimal-demo-stage";
import { pilotDemoStageIds, type PilotDemoStageId } from "@/lib/pilot/public";

type DemoStagePageProps = {
  params: Promise<{ stage: string }>;
};

export const metadata: Metadata = {
  title: "Executable contract-alignment walkthrough · ZIAAP",
  description: "A server-authoritative synthetic walkthrough of bilateral expectations, symmetric reveal, counsel revision and retesting.",
};

export function generateStaticParams() {
  return pilotDemoStageIds.map((stage) => ({ stage }));
}

export default async function DemoStagePage({ params }: DemoStagePageProps) {
  const { stage } = await params;
  if (!pilotDemoStageIds.includes(stage as PilotDemoStageId)) redirect("/demo");
  return <MinimalDemoStage stage={stage as PilotDemoStageId} />;
}

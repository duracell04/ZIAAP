import type { Metadata } from "next";
import { PilotReviewer } from "@/components/pilot-reviewer";

export const metadata: Metadata = {
  title: "C0.5 reviewer mode · ZIAAP",
  description: "Event-derived transition, access, dependency, provenance and evaluation evidence for the synthetic Pilot 01 vertical slice.",
};

export default function PilotReviewerPage() { return <PilotReviewer />; }

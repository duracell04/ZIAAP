import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const submissionPath = resolve(process.argv[2] ?? "data/pilot-01-scripted-conventional-submission.json");
const packetPath = resolve("data/pilot-01-conventional-review-packet.json");
const manifestPath = resolve("data/pilot-01-evaluation-manifest.json");
const submission = JSON.parse(readFileSync(submissionPath, "utf8"));
const packet = JSON.parse(readFileSync(packetPath, "utf8"));
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

for (const field of ["submissionId", "packetId", "reviewerIdentity", "reviewerCapacity", "blindStatus", "startedAt", "endedAt", "issues", "questions", "revisions", "syntheticHarnessOnly"]) {
  if (!(field in submission)) throw new Error(`Conventional review submission is missing ${field}.`);
}
if (submission.packetId !== packet.packetId) throw new Error("Submission packetId does not match the blinded packet.");
if (!Array.isArray(submission.issues) || !Array.isArray(submission.questions) || !Array.isArray(submission.revisions)) throw new Error("Issues, questions and revisions must be arrays.");
if ("expectedReferenceIssues" in packet || "expectedReferenceIssueIds" in packet) throw new Error("Blinded packet exposes the expected issue set.");
if (!Array.isArray(packet.documents) || packet.documents.some((document) => !document.text)) throw new Error("Blinded packet must contain the reviewable document text.");
const expected = new Set(manifest.expectedReferenceIssueIds);
const identified = new Set(submission.issues.map((issue) => issue.id));
const omissions = [...expected].filter((id) => !identified.has(id));
const falsePositives = [...identified].filter((id) => !expected.has(id));
const durationMinutes = (Date.parse(submission.endedAt) - Date.parse(submission.startedAt)) / 60_000;
if (!Number.isFinite(durationMinutes) || durationMinutes < 0) throw new Error("Review start/end times are invalid.");

process.stdout.write(`${JSON.stringify({
  submissionId: submission.submissionId,
  evidenceClass: submission.syntheticHarnessOnly ? "scripted_synthetic_harness_only" : "requires_approved_human_evidence_review",
  durationMinutes,
  issueCount: submission.issues.length,
  questionCount: submission.questions.length,
  revisionCount: submission.revisions.length,
  omissions,
  falsePositives,
}, null, 2)}\n`);

# Pilot 01 conventional-review baseline

**Status:** Harness executable; human evidence pending

The blinded packet is `data/pilot-01-conventional-review-packet.json` and
contains the same six internally authored synthetic document versions as C0.5.
It excludes scenarios, rankings, results and the expected-issue scoring key;
that key is stored separately in the predeclared evaluation manifest. A
submission must validate against `ConventionalReviewSubmission` in
`lib/pilot/evaluation.ts` and record issues, questions, revisions, start/end
time, reviewer identity/capacity and blind status.

`data/pilot-01-scripted-conventional-submission.json` is deliberately labelled
`fixture_only_not_a_lawyer_review`. It tests import, duration and issue-set
scoring only. It provides no evidence of lawyer performance, superiority,
savings, usability or market value. The real-lawyer evidence slot remains
`pending`.

Commands:

```powershell
pnpm.cmd pilot:baseline
pnpm.cmd pilot:evaluate
```

The baseline command validates and scores the scripted JSON fixture. Replace
the input path only under an approved research protocol; preserve the original
submission and its digest. The evaluation command runs the predeclared scorer
and all deliberate corruption cases.

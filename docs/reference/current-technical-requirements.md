# C0.5 current technical requirements

> Normative technical reference for the synthetic executable vertical slice.
> The [Pilot 01 Protocol](../product/pilot-01-protocol.md) controls product and
> evaluation scope; the [architecture note](../pilot-01/c0.5-architecture-and-transitions.md)
> controls runtime details.

## Runtime boundary

The Next.js App Router application exposes a process-local, resettable and
non-production Pilot 01 runtime. `lib/pilot/` is separate from legacy
`ContractState`. `PilotMatter` is reconstructed solely from immutable events in
a lazily initialised server-side `EventSourcedMatterRepository`. The browser
receives projections and may send only schema-validated commands.

No database, production persistence, authentication, identity verification,
real payment, external invitation/email, cryptographic sealing, confidential
matter environment, electronic signature, legal appointment or legal effect is
implemented. Restart or demo reset loses the matter.

## Command contract

Every command contains `commandId`, `expectedMatterVersion`, an opaque synthetic
actor token, kind and validated payload. Guards fail closed for unauthorised or
out-of-order action, stale versions/dependencies, incomplete confirmation or
reveal, sealed-content mismatch, unconfirmed normalisation, terminal state and
any attempt to set legal effect. Successful command IDs are idempotent.

Capabilities for participation, responses, reveal, counsel approval and party
acknowledgment remain independent. `legalEffect` is a literal `none` throughout
the runtime.

## Integrity and projections

- Source documents and clause/scenario versions are immutable.
- Original response, model proposal and confirmed meaning are separate.
- Before reveal, parties see only their own raw response; shared/reviewer views
  see status and digest.
- Comparison consumes only current confirmed normalisations.
- One shared release exposes identical content to both parties.
- Upstream changes preserve originals, create invalidations and reject stale
  dependency use.
- Revisions create new objects and retest the same affected scenario.
- Event and artifact SHA-256 digests detect change only; they do not attest
  identity, runtime, signature, confidentiality or legal validity.

## Model boundary

The required `FixtureModelAdapter` is deterministic. Optional hosted execution
uses AI SDK v6 structured output with a declared Zod schema, is synthetic-only,
explicitly enabled and `executed_unverified`, and never silently falls back.
The local/private adapter is a contract mock only. Models may propose scenario,
materiality, normalisation, comparison, dependency and drafting objects but
cannot call commands or mutate state.

The intended architecture is provider-flexible, protocol-authoritative and
model-version-specific. Local/private and jurisdiction-specific deployment are
future requirements, not current capabilities.

## User routes

- `/` redirects to `/demo`;
- `/demo`, `/demo/contract`, `/demo/scenarios`, `/demo/expectations`,
  `/demo/divergence`, `/demo/retest` form the buyer story;
- `/demo/reviewer` exposes safe protocol evidence;
- old public stage values redirect to `/demo`;
- `/reference` preserves deferred I0–I2 architecture; and
- `/feedback` remains the separately governed FormSubmit research exception.

## Pilot APIs

All pilot routes are Node runtime, `force-dynamic` and `no-store`:

- `POST /api/pilot/demo`;
- `POST /api/pilot/demo/[matterId]/advance`;
- `GET /api/pilot/matters/[matterId]`;
- `POST /api/pilot/matters/[matterId]/commands`;
- `GET /api/pilot/matters/[matterId]/review`; and
- `GET /api/pilot/matters/[matterId]/record`.

The final record route fails before closure. Reviewer events exclude state
snapshots so unrevealed raw party content is not exposed.

## Verification

Automated evidence covers success and terminal branches, refusal, withdrawal,
authority, concurrency, idempotency, access projections, reveal attacks,
sealed-content mismatch, dependency staleness/invalidation, event replay,
adapter parity, scoring mutations, revision/retest, legal status and routes.

```powershell
pnpm.cmd typecheck
pnpm.cmd lint
pnpm.cmd test
pnpm.cmd build
git diff --check
```

Browser review covers the complete buyer path and reviewer mode at desktop,
tablet and 390 px, keyboard focus, Back/Forward, reset, network failure and
console errors. Machine evidence does not establish expert approval, legal
validity, security, usability or recruitment readiness.

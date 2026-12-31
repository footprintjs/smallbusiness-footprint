# 5.2.0 — 2026-12-31

- Added opt-in server and browser testing modules for offline commerce exercises. The practice menu lists only registered cases. A missing response stays unknown.
- Updated the exact Blueprint dependency to 5.1.0. Keep the same engine and reader across the host and libraries.

# 5.1.0 — 2026-12-31

- Added read-only Why explanations for saved commerce checks, including business rules. A separate native reader checks the recorded decision, inputs and forward impact with Foottrace. Unsupported evidence stays unknown.

# 5.0.0 — 2026-12-31

- Standalone operations now preserve redaction settings and accept one private request reference. The host controls replay protection and disposal. Display charts cannot consume a pending operation.
- Migration: Upgrade Blueprint to 5.0.0, FootPrintJS to 17.0.1 and Foottrace to 4.6.3 together. Custom flow builders must share the same engine and reader. If your app requires Foottrace 3, keep both commerce libraries on 4.0.0.
- Check a saved order with complete and missing evidence before enabling new captures. Include `derived` and `recorded-derivation` if your app handles every graph edge.

# 4.0.0 — 2026-12-15

- Migration: Upgrade to Blueprint 4.0.0, FootPrintJS 15.0.0 and Foottrace 3.3.1 as a set. Regenerate the host lockfile. Custom flow builders must use the same engine as the library. Check one saved order with full evidence and one with missing evidence before enabling new recordings.

# 3.0.0 — 2026-12-14

- Migration: Upgrade to Blueprint 3.0.0, footprintjs 14.11.0 and foottrace 3.3.1 as a set. Confirm one shared engine and reader before enabling new recordings.

# 2.2.0 — 2026-12-13

- Pin Blueprint 2.1.0 and expose its direct action recorder deadline (`traceRecorderTimeoutMs`, default 250 ms). A slow recording does not reverse an acknowledged operation.
- Require nonblank checkout identifiers and state. Compare inventory and publication receipts with the original request, even if a provider edits its command.
- Preserve a valid service acknowledgement when reading an explicitly requested private response fails.
- Register prepared service requests only for the guarded run so failed setup cannot retain private commands.
- Add opt-in direct action cause capture and scoped observations for checkout, payments, campaigns, inventory and publication on direct actions and built-in services. Unconfirmed effects remain unknown.

# 2.1.0 — 2026-11-27

- Add owner runbooks with a recorded read-only finding, a native approval checkpoint, and one scoped, idempotent action port.

# 2.0.0 — 2026-11-26

- Migration: align the commerce package with Blueprint 2.0.0, FootPrint 14.3.0 and Foottrace 2.3.2. Consumers that supply the engine or reader directly must use this same version set.
- The source workspace uses the published Blueprint 2.0.0 archive. See the [verification steps](docs/QUICKSTART.md#version-200).

# 1.1.0 — prepared 2026-11-14

- Add optional immutable `commerceFailureExplanationTemplates` wording for recorded access rejection, unknown write effects, observed retry recovery and unconfirmed troubleshooting storage. Blueprint owns matching, canonical observations and uncertainty; these presets add no causal findings, repair actions or permissions.
- Require Blueprint 1.1.0 for its evidence-preserving explanation formatters. Release Blueprint before this package; preparation does not publish either package.

# 1.0.0 — 2026-11-12

- Migration: require FootPrint 12.0.0 and Foottrace 1.15.0 on Node 24.15–24.x.
- Migration: require Blueprint 1.0.0. The source checkout uses the final reviewed Blueprint release archive for development; the public dependency stays a numeric version and must be published first.
- Exercise saved commerce traces with the current native attempt decisions and partial-write associations through the shared Blueprint and Foottrace readers.
- Retain the published 0.9.0 functionality and current source checks. Missing, incomplete or failed capture stays unknown; no capture defaults, provider policy or business acknowledgement changes.
- Validate source candidates against the current source manifest, separately from exact-byte publication approval.

# 0.9.0 — expected-execution evidence

- Adopt the reviewed Blueprint 0.9 compatibility range for expected-execution coverage alongside recorded cause evidence.
- Document how a host describes expected commerce work and reports missing execution proof without claiming a cancellation, refund or shipment succeeded or failed.
- Keep checkout, after-sales, stock and publication decisions unchanged. This release adds no provider calls, retries, LLM requests or automatic actions.

Prepared 2026-10-18. Publication, registry-byte verification and application deployment are separate release steps.

# 0.8.0 — local connected-cause candidate; not published

- Use exact Foottrace 1.4.0 and the reviewed Blueprint 0.8 compatibility range.
- Capture real per-write read provenance and optional Blueprint control/attention facts beside redacted after-sales and composed-service snapshots.
- Isolate missing diagnostic capture from authoritative acknowledgements; preserve payment, stock and publication decisions.

Local immutable artifacts only; public npm release tooling and publication are separate.

# 0.7.0 — local connected-record candidate; not published

- Add optional per-execution `recordSink` and bounded `recordSinkFlushTimeoutMs` host hooks to after-sales, using the native Foottrace port with no storage/provider dependency.
- Generate an independent diagnostic UUID per execution; return an optional trace locator and factual flush result without replacing native addresses or claiming durable storage.
- Use report/manual native recording and bounded final drain so a diagnostic factory, entry write or flush failure cannot reverse or retry an acknowledged refund.
- Keep raw diagnostic adapter error text redacted and preserve actual native sink loss accounting. An interrupted stored prefix stays visibly incomplete.

Local candidate only; no npm publication or deployment is performed by this change.

# 0.6.0 — local provider-evidence candidate; not published

- Add the explicit `smallbusiness-footprint/diagnostics/runtime` entry with `createCommerceBoundaryRecorder`, a thin wrapper over Blueprint's native recorder. Hosts retain their own vendors, storage, retries and reconciliation decisions.
- Classify bounded database/transport and payment SDK metadata without copying raw errors, inventing HTTP statuses or claiming an upstream outage. Actual numeric status and explicit trusted host policy take precedence.
- Add 12 opt-in local SDK-double scenarios using the actual runtime collector; preserve all 27 existing commerce scenarios. Distinguish logical SDK calls from observed transport attempts, retain unknown write outcomes, and disclose late/partial evidence.
- Add the optional after-sales `withBoundaryScope` host hook and `boundaryDiagnostics` trace sidecar, with isolated per-run collectors and unchanged default behavior.
- Keep private payloads, provider operation keys and test counters outside stored diagnosis inputs. No model, vendor SDK or network dependency is added.

Local candidate only; no npm publication or deployment is performed by this change.

# 0.5.0 — published 2026-10-16

- Extract 27 local real-FootprintJS commerce failure scenarios into the explicit `smallbusiness-footprint/testing` entry, with typed paired storage ports and immutable scenario metadata.
- Add the vendor-SDK-free `smallbusiness-footprint/diagnostics` commerce adapter normalization wrapper over Blueprint 0.5 diagnostics.
- Keep private fault scripts, provider ledgers and test counters outside diagnostic evidence; preserve actual native attempt bindings, unknown write effects and separate diagnostic failures.
- Keep application UI, translations, runtime provider wiring and durable storage outside this library. Existing checkout, shipping, publication and after-sales entry points remain unchanged.

Published archives were verified against the reviewed release bytes and adopted separately by an application.

# 0.4.0 — 2026-10-16 (prepared; publication pending)

- Pin Blueprint 0.4.1 and FootprintJS 10.1.0.
- Preserve vendor-neutral shipping, owner-approved cancellations/returns/refunds and per-shop policy configuration.
- Read trace runtime metadata from the public installed engine manifest and retain optional trusted execution controls.
- Preserve checkout, publication, authorization and authoritative repository/provider decisions.

Publication and final stable-package validation are pending.

# Private engine preparation — historical, unpublished

- Preserve owner-approved cancellation, return and refund flows plus vendor-neutral shipping from the existing after-sales candidate.
- Prepared coordinated framework and engine candidates with host-owned execution controls.
- Add optional trusted engine controls for direct actions and after-sales runs, preserving defaults and authoritative provider/repository decisions.
- Record actual engine runtime version alongside native after-sales traces.

Historical local artifacts only; no npm publication.

# 0.3.1-shipping.1 (local candidate)

- Add vendor-neutral shipping contracts, explicit adapter registry, and verified webhook boundary.
- Retain all functionality from the published 0.3.0 release.

# Changelog

## 0.3.0 — prepared single-Blueprint-package release

Prepared on 2026-10-12; npm publication is pending.

- Replaced six former `@footprint/*` dependencies with the single `footprint-blueprint@0.4.0` package and focused framework imports.
- Retained the optional commerce package, browser metadata entry, authoritative operation ports and separate `footprintjs@10.0.0` engine.
- Updated the two-artifact release-kit quickstart and migration documentation.

This is a packaging migration for modern consumers. Existing school and booking compatibility workspaces are not automatically upgraded. Direct action evidence and recorded service-flow results retain their distinct boundaries. Hosts still own authentication, transactions, idempotency, providers and durable recovery.

The inherited commerce suite contains 217 tests; the generated release record identifies actual candidate verification results.

## Earlier preparation — historical

## 0.2.4 — prepared release

Prepared on 2026-10-12; not yet published to npm.

- Consolidated the tested library into the canonical `footprintjs/smallbusiness-footprint` checkout.
- Added repository, issue, public-access and package-file metadata, a build-before-pack hook and a tarball-based quickstart guide.
- Updated the package dependency matrix to Actions / Platform 0.3.2 and Features / Tenancy / Seed / Adapters 0.2.1.

Runtime source is unchanged from local 0.2.3. The existing metadata-only browser entry point and backend execution boundaries remain in place.

## Tested local 0.2 baseline

- Migrated from the older demo runtime to FootPrint.js 10.0.0, ESM and Node 24.
- Required configured providers, trusted authorization, full scope and strict schemas before executing business operations.
- Added authoritative checkout, inventory and publication ports, captured guards, private request storage and safe recorded summaries.
- Allowed additional profile and module definitions while validating their dependencies.

Direct Blueprint actions expose shared execution evidence. SMB recorded service flows retain their separate native-recording result; they do not automatically supply common observation/effect receipts. A host reports shared evidence at its explicit application publication boundary.

Hosts continue to own storage transactions, payment/email providers, idempotency and durable recovery. See [the integration guide](docs/INTEGRATION.md) for migration from 0.1.

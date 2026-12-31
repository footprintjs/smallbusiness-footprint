# smallbusiness-footprint

For backend developers connecting configurable commerce workflows to their own storage and authoritative providers.

[Release-kit quickstart](docs/QUICKSTART.md) · [Integration contracts](docs/INTEGRATION.md) · [Guarantees and ownership](#guarantees-and-ownership)

**Version 5.2.0** requires `footprint-blueprint@5.1.0`, `footprintjs@17.0.1`, `foottrace@4.6.3` and `zod@4.6.5` on Node 24.15–24.x. See the [migration and verification steps](docs/QUICKSTART.md#current-checkout).

SMB is optional. Framework-only applications use Blueprint directly; commerce consumers can install SMB and its declared dependencies are installed automatically. Within Blueprint, focused subpaths select runtime entry graphs and dynamic `import()` provides loading on demand. Ordinary dependency downloads still occur at package installation.

For a read-only explanation of a saved failure, see [one-click Why](docs/WHY.md) and [checking a native record](docs/WHY-NATIVE.md).

Use the [release-kit quickstart](docs/QUICKSTART.md) to run the bundled booking and publication examples. See the [changelog](CHANGELOG.md) for the packaging migration.

A commerce configuration and operation library built on footprint-blueprint and FootPrintJS. It supplies seven modules, two example business profiles, terminology, strict action schemas, scoped execution and recorded operation charts. Applications supply storage and authoritative business implementations.

Use `smallbusiness-footprint/metadata` in a browser to consume profiles, modules, capabilities and action declarations without importing the Node runtime or Footprint executor. Use the main entry point for backend execution.

[Owner-approved runbooks](docs/OWNER_RUNBOOKS.md) shows how to pause for approval and resume a scoped action with durable repeat protection.

## Safe execution

```ts
import { createMemoryProfileStore } from 'footprint-blueprint/platform';
import { createBusinessPlatform, createPublicationOperation } from 'smallbusiness-footprint';

const scope = { tenantId: 'brand-a', unitId: 'brand-a' };
const profileStore = createMemoryProfileStore([
  { ...scope, profileType: 'kids-boutique', revision: 1, createdAt: '2030-01-01T00:00:00Z' },
]);
const platform = createBusinessPlatform({
  scope,
  profileStore,
  authorizer: ({ action, context }) => authorizeTrustedActor(context, action.requiredPermissions),
  providers: {
    publication: { publish: createPublicationOperation({
      publish: (command, context) => existingAtomicPublisher(command, context),
    }) },
  },
});
const result = await platform.executeServiceFlow(
  { ...scope, userId: authenticatedActorId },
  'publish-storefront',
  { kind: 'activate', source: { kind: 'theme', id: 'theme-1' }, expectedVersion: 4, expectedRevision: 2 },
);
```

The example's authorization and publisher functions are application ports, not library implementations. An omitted authorizer denies all actions. An absent provider is unavailable, rather than reporting a successful payment, send, schedule or stock change. The publication bridge preserves captured guards and verifies the actual committed receipt; it does not replace the application's atomic publication flow.

Customer input, shipping, email, unsubscribe/payment tokens and private response values stay in request-local storage. Recorded charts contain an opaque request reference and whitelisted outcome summaries. HTTP hosts may explicitly opt into `includeResponse: true`; that private response must not be persisted as telemetry. Application authorizers are responsible for authentication, ownership and permission checks using trusted context.

Checkout accepts an optional `emailVerificationToken` (at most 4096 characters) and an optional uppercase two-letter `shipping.country`. The proof reaches `BusinessCheckoutPort.reserve` unchanged through schema validation and dispatch. The application port must enforce required verification, proof binding and expiry before reserving stock. The library deliberately accepts generic cart variants/quantities and does not replace a brand's stricter cart, phone or address policies.

## Additional business profiles and modules

`createBusinessPlatform({ modules, profiles, ... })` accepts Blueprint definitions. Omitted arrays retain the two existing profiles and seven modules; supplied arrays replace the defaults. Extend with `[...allBusinessModules, customModule]` and `[...allBusinessProfiles, customProfile]`. Definitions are copied into an immutable registry, dependencies are validated, and unregistered profiles fail closed. Profile `meta.services` and `meta.theme` can supply commerce metadata; otherwise services follow its modules and the theme uses a neutral accent. A custom fulfillment hint is allowed in `schedulingPattern`.

Put custom terminology on the module that owns the term using Blueprint's `{ term: { default: 'Product', 'flower-shop': 'Bouquet' } }` format. To customize a built-in module, replace its definition in the supplied array while retaining its ID and dependencies. Blueprint resolves duplicate terms in module dependency order, with the first definition taking precedence. Config resolution, service charts and action dispatch use the configured registry. Custom modules also participate in unit overrides and transitive disabling. Registry helpers accept the same definitions/profile arrays; their no-argument forms still return the built-in defaults.

Adapter factories accept a fourth `{ profiles }` argument to admit configured profiles without admitting arbitrary profile strings. Default payment metadata uses `checkout-payment`, delegating to the configured `process-payment` operation without choosing a provider. The exported `stripeCheckoutAdapter` keeps its legacy explicit ID; migrate persisted mappings to `checkout-payment`, or register that legacy export explicitly.

A supplied repository is low-level, already bound to the declared store. `createOrder` and `updateStock` CRUD methods are not payment or stock-lock implementations and are never used as checkout/inventory fallbacks. Repositories without a store binding cannot execute through the platform.

## Guarantees and ownership

- Both direct actions and recorded service flows check configured implementation, profile modules, authorization and JSON schema before calling a port.
- Full tenant/campus/unit scope is captured at construction and checked at every context entry point. Explicit module disabling removes dependent modules.
- Typed checkout, inventory and publication bridges validate command and receipt contracts. Their adapters own transactions, idempotency, reservations, recovery, immutable snapshots and durable concurrency.
- A real provider acknowledgement is required for success. A later observational failure preserves that acknowledgement, so it cannot be mistaken for an unperformed operation.
- Footprint records the execution. The library does not provision distributed locks, payment providers, queues, durable checkpoints, scheduler jobs or email delivery.

For migration and provider contracts, see [docs/INTEGRATION.md](docs/INTEGRATION.md). Install from the frozen lockfile, then run `pnpm build`, `pnpm typecheck` and `pnpm test` from the SMB repository root on Node 24.15–24.x. Tests use local fixtures; the exact-head hosted checks and release validation record capture the actual results.

## Shared receipt boundary

Direct `executeAction` calls use Blueprint. Recorded `executeServiceFlow` calls keep their existing native snapshot, manifest, narrative and cause capture.

Set `captureCause: true` on the trusted `createBusinessPlatform` configuration to enable Blueprint cause capture on direct actions. The same flag adds provider metadata to `result.evidence` for direct actions and built-in services. A standalone service registry accepts the same flag. The option defaults to off. Customer commands cannot enable it.

| Action | Recorded provider method |
| --- | --- |
| `create-order` | `checkout.reserve` |
| `process-payment` | `payments.start` |
| `schedule-campaign` | `campaigns.schedule` |
| `send-campaign-batch` | `campaigns.sendBatch` |
| `update-stock` | `inventory.adjust` |
| `publish-storefront` | `publication.publish` |

The call is recorded at `execute-action` or `execute-operation` under the current run and store. Configure methods under `providers`. The built-in checkout, inventory and publication adapters also recognize their own validated port calls when used under `operations`.

- `acknowledged` means the local port returned a valid receipt. A pending payment receipt still leaves the charge unknown. Missing, rejected or invalid replies leave the effect `unknown`.
- Calls that never start supply no provider facts. Opaque overrides and custom service flows need their own observations. Provider facts exclude payloads, errors and child identifiers. A returned `traceRunId` alone cannot establish a causal link.
- Applications own authoritative transactions and receipt storage. Missing capture never authorizes a retry.

### Recorder wait

For a direct action, `traceRecorderTimeoutMs` limits how long Blueprint waits for an asynchronous `traceRecorder.record` result. The default is 250 ms. Pass an integer from 0 to 2000. Zero lets an already settled native promise finish its turn. A missed deadline reports a pending recording through `onTraceError` and preserves the action result. Persistence stays unknown. This deadline cannot interrupt synchronous work or cancel the recorder. Native sink flushing has a separate `recordSinkFlushTimeoutMs` setting.

## Shipping adapter extension

Version 0.4.0 adds a browser-safe `smallbusiness-footprint/shipping` API. See [bring-your-own shipping adapters](docs/SHIPPING_ADAPTERS.md).

## Owner-approved after-sales

`smallbusiness-footprint/aftersales` is a browser-safe contract/policy entry. `smallbusiness-footprint/aftersales/runtime` exports `createAfterSalesService` for backend execution. It uses real FootPrint charts, without a payment vendor or application import.

The default policy allows cancellation before a shipping/label claim wins, and returns within 30 days of recorded delivery with unworn condition and tags confirmed. `validateAfterSalesPolicy()` validates configurable per-store windows, requirements and enabled flags. Every case snapshots its policy; changing shop settings does not rewrite existing cases. Owner approval is always required. Return approval authorizes return shipment only: receipt and accepted inspection must precede a refund.

Inject `repository`, `payments`, a trusted `authorizer`, `storeId`, optional `policy`, `now`, `generateId`, and `onTrace`. Call `request(command, context)` or `action(command, context)`. Customer identity/order ownership and owner authentication come from the HTTP host, never the request body. Amounts are positive integer cents; selection uses stable saved-order line IDs and quantities.

The repository adapter must atomically deduplicate requests, allocate quantities, race cancellation holds against shipping claims, CAS case/order versions, and reserve refund amounts against captured money minus previous refunds and every pending reservation. A durable refund intent and stable key are saved **before** a provider call. An unknown result retains its reservation and reconciles by the same provider key or refund ID; absence is not permission to create another refund. Provider adapters must refuse replay after their idempotency-retention window. Confirmed failure is separate from pending/unknown; no fresh key is automatically generated.

Restock is a separate, exactly-once host transaction after confirmed refund and accepted return inspection. A full cancellation may mark the order cancelled. A partial cancellation retains a fulfillment hold for owner review: existing shipping snapshots must never send cancelled quantities. No hold is automatically released after cancellation refund/restock. Already-created labels require manual carrier review; the library does not claim it can atomically void one.

`onTrace` receives real native snapshot, chart structure, narrative, fixed stage/decision metadata and safe errors. Customer reasons, owner notes, identity, addresses, tokens, provider payloads and payment IDs stay in request-local closures. Diagnostic failures cannot reverse a saved case or provider acknowledgement. Hosts own private trace persistence, retention, notifications, payment credentials and any return-label cost policy. No emails, network calls or cloud services are installed by the library.

## Caller execution controls

`BusinessPlatformConfig.executionOptions` forwards the trusted Blueprint callback for direct actions. `createAfterSalesService` accepts `executionOptions: ({flowId}) => controls` with the same payload-free engine options. A caller may supply a signal, timeout or absolute deadline and trace correlation; omitting the callback preserves existing behavior. The engine owns their validation and enforcement. This does not add retry rules or authorize refunds, restocking, labels or background work. After-sales native traces retain the caller correlation and report the actual running engine version. Recorded service-flow execution remains a separate API.

### Offline practice menu

Use [the simulator guide](docs/LOCAL-SIMULATOR.md) to offer a service, API and error selector for your registered examples. Import the testing modules only in your local practice process.

### Local commerce failure testing

Use the explicit `smallbusiness-footprint/testing` entry in developer tooling to exercise 27 local commerce scenarios. It runs real FootprintJS attempts with local database, payment and shipping doubles: request rejection, authorization, throttling, retry recovery/exhaustion, timeout/cancellation, circuit admission, budget admission, idempotency protection, unknown payment effects, independent reconciliation reads and separate trace-storage/observer failures. It has no vendor SDK, cloud, model, email or filesystem dependency.

```js
import { listFailureScenarios, runFailureScenario } from 'smallbusiness-footprint/testing';
import { diagnoseFailureRecording } from 'footprint-blueprint/diagnostics';

const { record, observed } = await runFailureScenario('payment-timeout-unknown');
const diagnosis = diagnoseFailureRecording(record);
// The recorded payment outcome is unknown. Reconcile; do not blindly resend a charge.
```

`record` is the stored/reloaded evidence envelope. `observed` contains separate test counters; it is never an input to diagnosis. The scenario plan and simulated provider ledger stay private. No scenario name or expected answer appears in the record. The catalog is immutable.

The default recording store is private in-memory JSON. Hosts can provide **both** `persist(record)` and `load({storeId, runId, flowId})`; exact read-back identity/content is checked. Storage failure returns a visibly missing native record and no unsaved sidecar evidence. Host storage implementations own tenant isolation, durable writes and retention. Importing this entry does not enable fault injection anywhere: do not mount it as a production or public HTTP route.

`smallbusiness-footprint/diagnostics` exports `normalizeCommerceBoundaryError`. It recognizes AWS-shaped **database** auth/throttle names with actual numeric HTTP metadata without importing an AWS SDK or changing the status. Other vendor classifications can use Blueprint's bounded `classify(fields)` callback. An explicit valid host classification takes priority over the optional database compatibility map; undefined, invalid or throwing classifiers retain safe built-in/default behavior. Classification is evidence, not a retry policy or proof that a provider is down. Public findings never expose provider messages or private payloads. Hosts own custom wording, translations and admin previews; the optional presets below supply reusable commerce wording without changing the diagnosis.

#### Optional problem and next-step wording

`commerceFailureExplanationTemplates` is immutable, optional data for Blueprint's evidence-preserving explanation formatter. It supplies short commerce problem text and suggested checks for actual recorded finding codes. Without these presets, the formatter uses its generic defaults. A host may supply its own reviewed template catalog instead.

```js
import { commerceFailureExplanationTemplates } from 'smallbusiness-footprint/diagnostics';

// Pass as { templates: commerceFailureExplanationTemplates } to
// Blueprint's formatFailureExplanation or createFailureExplanation.
```

Keep the formatter's canonical **Problem → Recorded cause → Suggested next step**, evidence references and unknowns visible. Configured wording is authored business guidance; it is not a new finding or a verified solution. No preset provides cause text, executes a repair or grants permission. An unknown write effect uses Blueprint's mandatory check of the original operation before another write. A generic service failure does not select a shipping or inventory explanation without an admitted business finding code.

These are reusable test workflows, not a generic production circuit breaker, payment reconciler or shipping provider implementation. Runtime commerce continues to use the existing provider interfaces and authoritative receipts.

The commerce normalizer is opt-in. A host that uses a different provider can import Blueprint's `normalizeBoundaryError` directly and supply its own classifier; choosing this testing entry does not register or replace any production provider adapter.

### Native provider-boundary recording

`smallbusiness-footprint/diagnostics/runtime` exports `createCommerceBoundaryRecorder`. It delegates to Blueprint's recorder and supplies commerce normalization by default; custom vendors can pass their own `normalizeError`. It does not load a provider SDK, create a retry loop, persist a record or decide whether a payment succeeded. The existing `/diagnostics` normalization entry stays separate from this runtime entry.

Attach `recorder.flowRecorder` to the request's actual executor and wrap the raw provider call with `recorder.run(scope, operation, work)`. Pass the supplied abort signal/deadline to the provider adapter. Where the adapter can observe each real transport attempt, report it with `context.observePhysical`; those observations bind actual native records to their logical SDK call. A single SDK call with three SDK-internal attempts is one logical call and three reported transport attempts, never four sends. Missing transport reports leave that count unknown. A native observed-record retry interpretation does not establish the SDK's own retry decision.

The explicit testing entry also exports `BOUNDARY_EVIDENCE_SCENARIOS` and `runBoundaryEvidenceScenario` for 12 local SDK-double scenarios using this public recorder. They supplement the original 27 scenarios. Faults, timing and dispatch counters stay outside diagnosis; provider SDK and cloud/model calls remain absent. See [provider evidence](docs/PROVIDER-EVIDENCE.md) for storage assembly, classification precedence, reconciliation and partial evidence.

The separate test counters distinguish `admittedCalls` (all local-port admission attempts, including circuit refusals and authoritative reconciliation reads), `physicalCalls` (local sends that reached the provider double), and `physicalWriteAttempts` (attempted write sends, never proof of commitment). Host-loaded records undergo Blueprint's bounded getter-safe validation before identity checks or serialization.

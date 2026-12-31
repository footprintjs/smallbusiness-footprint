# Offline error simulator

A shop registers only its supported examples on a disposable server. Blueprint runs exactly one named callback. Smallbusiness adds the commerce words and supplies a standalone browser module. No production service discovers or loads these modules through the default entry.

1. Import `createCommerceSimulator` from `smallbusiness-footprint/testing/simulator` in a local launcher.
2. Give it a list of operations. Each names the connection (`store`, `provider`, `infrastructure` or `business`), service and API. Its cases have a unique ID, a supported fault, an optional readable label and a trusted callback.
3. Return only `catalog` to the practice UI. On a protected, local-only POST, validate one ID, call `run(id)` and return only the safe results the screen needs.
4. Serve `smallbusiness-footprint/testing/simulator/ui` as an ES module. Call `mountCommerceSimulator(container, { catalog, run, clear })`. The generated menu filters the next choice after every selection. Call the returned cleanup function on navigation. Set `--practice-accent` on the container to match the shop.

```ts
import { createCommerceSimulator } from 'smallbusiness-footprint/testing/simulator';

const localQuote = (status?: number) => ({ observedStatus: status ?? null });
const practice = createCommerceSimulator([
  { category: 'provider', service: 'Courier', api: 'Get quote', cases: [
    { id: 'no-service', fault: 'http-503', run: fault => localQuote(fault.status) },
    { id: 'missing-rate', fault: 'missing', run: () => localQuote() },
  ] },
]);
```

The example models two outcomes in memory. For an integration test, replace localQuote with your local handler using an isolated provider. A callback is trusted application code. This library cannot prevent a live adapter from making a real charge. Isolate processes, credentials, data and transport in the launcher. Never mount a practice API on a live store.

The screen's async run callback opens the real saved-order Why view and returns nothing, or returns `{ observedStatus }` when the browser observed the checkout reply before an order existed. Pass null when no reply was received. If you display saved orders, provide a clear callback to remove the prior order when the selection changes and before every run, including repeats. A menu choice never proves a cause. A status alone cannot establish delivery, payment, retry or why a service failed.

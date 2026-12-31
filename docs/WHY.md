# Show why a saved check stopped

Use `readCommerceWhy` for an order and a particular occurrence. It returns three short labels in source, check, outcome order. Start at the outcome for Why and follow the steps back. Show a later recovery separately. A successful retry alone does not prove payment or delivery.

```ts
import { readCommerceWhy } from 'smallbusiness-footprint/diagnostics/why';

const view = readCommerceWhy(
  { subject: 'order-4', run: 'review-8' }, // separately selected, authorized record
  { subject: 'order-4', run: 'review-8', kind: 'stock', available: 1, required: 2, shortfall: true },
);
if (view.status === 'explained') console.log(view.steps);
```

The caller admits the record before creating this small projection. Verify ownership, identity, freshness, consistency and the actual failed check. Use [the native reader](WHY-NATIVE.md) first for compatible saved runs. Older systems can supply their own validated results. Never substitute the current inventory, infer a decision from two reads, or accept a reason from a URL. The reader checks the supplied facts for consistency. It cannot authenticate them.

A gateway record must include an explicit timeout reason. Retrying for any other reason cannot establish a timeout. A database refusal applies only to this save attempt. Check any earlier attempts separately.

Pass plain data, with only the keys in `CommerceWhyRecord`. Use opaque identifiers (letters, digits, period, dash, underscore or colon, up to 256 characters). The result contains no identifiers. Show the numbers only when the owner may see them. Keep private reasoning and customer contact details out of the input. Live proxies are outside this contract.

The supported cases cover shipping, payment, gateway waits, stock, availability, a refused database receipt, a reply timeout and bank authorization. For another numeric rule supply the actual recorded false comparison with nonnegative safe integers and one of `lt`, `lte`, `gt`, `gte`, `eq`. Missing, contradictory or unsupported inputs return `{ status: 'unknown' }`. No provider, database or model is called.

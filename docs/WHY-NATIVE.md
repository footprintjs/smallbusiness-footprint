# Reading a saved check

Use `readCommerceCheck` for one authorized, serialized FootPrintJS run and a separately supplied expectation. The host checks the receipt, order ownership, operation identity and storage integrity before calling. It chooses the rule from trusted code. Never choose a policy from an untrusted record. Keep the snapshot private.

The reader accepts at most 16,384 JSON characters for a single root run. It checks the original writes, decision and branch. Foottrace then follows the recorded links backward from the finding, and checks forward reachability from every input. It runs no business operation.

| Check | Required record |
| --- | --- |
| Signal | A 64-character lowercase hex scope fingerprint, one equality rule and its matching branch. |
| Message | The bound request and two field counts. The supplied count must be lower than the requirement, with at most 99 required fields. |
| Stock | The bound request, recorded available quantity and recorded demand. A separate availability flag does not prove the quantity comparison ran. |

For both numeric checks, the record must include the derived comparison and its two operands. Use `derive()` and `decide()` with full reads, read sources, write provenance, capture coverage and a control dependency recorder. The stage and field names below match the source tests in `src/diagnostics/why-native/__tests__/native.test.ts`.

A positive result carries edge kinds and whether forward impact was found. It never includes customer data or the values used by the comparison. Its `complete` flag stays false because the local check alone cannot explain everything outside it. Missing or incompatible evidence returns `undefined`. This reader does not authenticate the archive or infer what happened inside a provider.

Import `readCommerceCheck` from `smallbusiness-footprint/diagnostics/why/native`. Pass the JSON string and one of the independent expectations below. Each protected field must have a single recorded set at its named visit, unchanged at the end of the run.

- `{kind:'signal', binding, signal, finding}` expects `observe` to save binding and signal, `rule` to compare signal by equality, then `matched` to save finding. The default is `unknown`.
- `{kind:'stock', binding, supplied, expected}` starts with `inventory` saving request (the binding) and supplied, then `demand` saving expected.
- `{kind:'message', binding, supplied, expected}` has the same inputs at `message` and `template`.

Both quantity checks end in `compare` deriving `shortfall` from supplied less than expected, `check` testing shortfall equal to true (default `unclear`), and `short` writing finding as `insufficient-stock` or `missing-detail` respectively.

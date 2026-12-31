# Reading a saved check

Use `readCommerceCheck` for one authorized, serialized FootPrintJS run and a separately supplied expectation. The host checks the receipt, order ownership, operation identity and storage integrity before calling. It chooses the rule from trusted code. Never choose a policy from an untrusted record. Keep the snapshot private.

The reader accepts at most 16,384 JSON characters for a single root run. It checks the original writes, decision and branch. Foottrace then follows the recorded links backward from the finding, and checks forward reachability from every input. It runs no business operation.

| Check | Required record |
| --- | --- |
| Signal | A 64-character lowercase hex scope fingerprint, one equality rule and its matching branch. |
| Message | The bound request and two field counts. The supplied count must be lower than the requirement, with at most 99 required fields. |
| Stock | The bound request, recorded available quantity and recorded demand. A separate availability flag does not prove the quantity comparison ran. |

For both numeric checks, the record must include the derived comparison and its two operands. Use `derive()` and `decide()` with full reads, read sources, write provenance, capture coverage and a control dependency recorder. The adjacent tests show the required stage and field names.

A positive result carries edge kinds and whether forward impact was found. It never includes customer data or the values used by the comparison. Its `complete` flag stays false because the local check alone cannot explain everything outside it. Missing or incompatible evidence returns `undefined`. This reader does not authenticate the archive or infer what happened inside a provider.

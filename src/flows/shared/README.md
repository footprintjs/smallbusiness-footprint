# Prepared operations

These charts receive one opaque reference to a private, authorized command.
The service composer supplies it in the initial context. A trusted host
running a chart directly may pass it in the frozen run input instead. Mixing
the two sources is refused. The host owns authentication, validation, store
scope, replay protection and disposal of the command.

Only the safe receipt summary enters chart output. A provider's acceptance
alone leaves delivery unknown. See the adjacent tests for the direct paths
and `src/__tests__/scenario/requestLifetime.test.ts` for the composer.

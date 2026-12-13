import type { EvidenceCollector, EvidenceReporter, ExecutionEvidence } from 'footprint-blueprint/actions';
import { createEvidenceCollector } from 'footprint-blueprint/actions';
import type { BusinessOperation, BusinessOperationContext, BusinessOperationReceipt } from './operations.js';
import { validateBusinessReceipt } from './operations.js';

type Reserve = (...args: [...Parameters<BusinessOperation>, entered?: () => void]) => ReturnType<BusinessOperation>;
export type CheckoutCapture = {
  readonly reporter: Pick<EvidenceReporter, 'observe' | 'effect'>;
  readonly reserve?: BusinessOperation;
  readonly runtimeStageId: 'execute-action' | 'execute-operation';
};

// Only this package's checkout bridge can signal entry after its command validation.
// Never pass a reporter or an additional argument to a host operation.
const bridges = new WeakMap<BusinessOperation, Reserve>();
export function checkoutBridge(reserve: Reserve): BusinessOperation {
  const operation: BusinessOperation = (input, context) => reserve(input, context);
  bridges.set(operation, reserve);
  return operation;
}

/** Preserve the operation's receiver and validate the acknowledgement exactly once. */
export async function invokeCheckout(
  operation: BusinessOperation, input: Parameters<BusinessOperation>[0], context: BusinessOperationContext,
  capture: CheckoutCapture, receiver?: unknown,
): Promise<BusinessOperationReceipt> {
  const bridge = bridges.get(operation);
  if (typeof operation !== 'function' || (!bridge && operation !== capture.reserve)) {
    return validateBusinessReceipt(await Reflect.apply(operation, receiver, [input, context]));
  }
  const { reporter, runtimeStageId } = capture;
  const fact = { kind: 'checkout', operation: 'reserve', runtimeStageId };
  let started = false;
  let acknowledged = false;
  const enter = () => {
    started = true;
    try { reporter.observe(fact); } catch { /* Observation cannot veto the operation. */ }
  };
  try {
    if (!bridge) enter();
    const reply = bridge ? await bridge(input, context, enter) : await Reflect.apply(operation, receiver, [input, context]);
    const receipt = validateBusinessReceipt(reply);
    acknowledged = true;
    return receipt;
  } finally {
    if (started) {
      try { reporter.effect({ ...fact, phase: acknowledged ? 'acknowledged' : 'unknown' }); }
      catch { /* Keep the original receipt or error. */ }
    }
  }
}

export function serviceCollector(): EvidenceCollector | undefined {
  try { return createEvidenceCollector(); } catch { return undefined; }
}

export function serviceEvidence(
  collector: EvidenceCollector, context: BusinessOperationContext, runId: string, succeeded: boolean,
): ExecutionEvidence | undefined {
  try {
    const evidence = collector.finalize({
      runId, engineRunId: runId, actionId: 'create-order', nativeRecording: true,
      scope: { tenantId: context.tenantId, unitId: context.unitId, profileType: context.businessType,
        ...(context.campusId ? { campusId: context.campusId } : {}) },
      outcome: { status: succeeded ? 'succeeded' : 'failed' },
    });
    return evidence?.scope ? evidence : undefined;
  } catch { return undefined; }
}

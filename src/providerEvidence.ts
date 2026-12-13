import type { EvidenceCollector, EvidenceReporter, ExecutionEvidence } from 'footprint-blueprint/actions';
import { createEvidenceCollector } from 'footprint-blueprint/actions';
import type { BusinessOperation, BusinessOperationContext, BusinessOperationReceipt } from './operations.js';
import { providerMethod, type ProviderAction, validateBusinessReceipt } from './operations.js';

type InvokePort = (...args: [...Parameters<BusinessOperation>, entered?: () => void]) => ReturnType<BusinessOperation>;
export type ProviderCapture = {
  readonly reporter: Pick<EvidenceReporter, 'observe' | 'effect'>;
  readonly actionId: ProviderAction;
  readonly configured?: BusinessOperation;
  readonly runtimeStageId: 'execute-action' | 'execute-operation';
};

// Typed ports signal entry only after validation. Never pass an evidence writer
// or extra argument to a host callback. A bridge wired to another action cannot attest it.
const bridges = new WeakMap<BusinessOperation, { actionId: ProviderAction; invoke: InvokePort }>();
export function providerBridge(actionId: ProviderAction, invoke: InvokePort): BusinessOperation {
  const operation: BusinessOperation = (input, context) => invoke(input, context);
  bridges.set(operation, { actionId, invoke });
  return operation;
}

/** Preserve the operation's receiver and validate the acknowledgement exactly once. */
export async function invokeProvider(
  operation: BusinessOperation, input: Parameters<BusinessOperation>[0], context: BusinessOperationContext,
  capture: ProviderCapture, receiver?: unknown,
): Promise<BusinessOperationReceipt> {
  const bridge = bridges.get(operation);
  if (typeof operation !== 'function' || (bridge ? bridge.actionId !== capture.actionId : operation !== capture.configured)) {
    return validateBusinessReceipt(await Reflect.apply(operation, receiver, [input, context]));
  }
  const { reporter, runtimeStageId } = capture;
  const fact = { ...providerMethod(capture.actionId), runtimeStageId };
  let started = false;
  let acknowledged = false;
  const enter = () => {
    started = true;
    try { reporter.observe(fact); } catch { /* Observation cannot veto the operation. */ }
  };
  try {
    if (!bridge) enter();
    const reply = bridge ? await bridge.invoke(input, context, enter) : await Reflect.apply(operation, receiver, [input, context]);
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
  collector: EvidenceCollector, actionId: ProviderAction, context: BusinessOperationContext, runId: string, succeeded: boolean,
): ExecutionEvidence | undefined {
  try {
    const evidence = collector.finalize({
      runId, engineRunId: runId, actionId, nativeRecording: true,
      scope: { tenantId: context.tenantId, unitId: context.unitId, profileType: context.businessType,
        ...(context.campusId ? { campusId: context.campusId } : {}) },
      outcome: { status: succeeded ? 'succeeded' : 'failed' },
    });
    return evidence?.scope ? evidence : undefined;
  } catch { return undefined; }
}

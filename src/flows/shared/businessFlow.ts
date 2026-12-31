import { flowChart } from 'footprintjs';
import type { FlowChart } from 'footprintjs';
import { ScopeFacade } from 'footprintjs/advanced';
import { invokeProvider, type ProviderCapture } from '../../providerEvidence.js';
import { BusinessOperationError, safeBusinessOutput, validateBusinessReceipt, safeBusinessFailure } from '../../operations.js';
import type { BusinessOperation, BusinessOperationContext, BusinessOperationReceipt } from '../../operations.js';
export type BusinessRequest = { input: Record<string, unknown>; context: BusinessOperationContext; receipt?: BusinessOperationReceipt };
export type BusinessRequestStore = { get(ref: string): BusinessRequest | undefined };
export type BusinessFlowDependencies = { operation?: BusinessOperation; requests: BusinessRequestStore };
export type BusinessFlowChart = FlowChart<unknown, ScopeFacade>;
export function createBusinessOperationFlow(actionId: string, dependencies: BusinessFlowDependencies, description = actionId): BusinessFlowChart {
  return buildOperationFlow(actionId, dependencies, description);
}

// The composer supplies a trusted context. A stand-alone executor supplies
// exactly one frozen argument instead. Never let one override the other.
function preparedReference(scope: ScopeFacade): string | undefined {
  const seeded = scope.getValue('input');
  const args = scope.getArgs();
  if (seeded !== undefined && Reflect.ownKeys(args).length !== 0) return undefined;
  const source = seeded === undefined ? args : seeded;
  if (!source || typeof source !== 'object' || Reflect.ownKeys(source).length !== 1) return undefined;
  const ref = Object.getOwnPropertyDescriptor(source, 'requestRef')?.value;
  return typeof ref === 'string' && ref.trim() ? ref : undefined;
}

export function buildOperationFlow(
  actionId: string, dependencies: BusinessFlowDependencies, description: string, capture?: ProviderCapture,
): BusinessFlowChart {
  const request = (scope: ScopeFacade) => {
    const ref = preparedReference(scope);
    const ctx = ref ? dependencies.requests.get(ref) : undefined;
    if (!ctx) throw new BusinessOperationError('BUSINESS_INPUT_INVALID', 'A private validated request is required');
    return ctx;
  };
  return flowChart<unknown, ScopeFacade>('Validate-Command', async scope => {
    const policy = scope.getRedactionPolicy();
    scope.useRedactionPolicy({
      ...policy,
      keys: [...(policy?.keys ?? []), 'input', 'requestRef'],
      patterns: [...(policy?.patterns ?? []), /email|token|shipping|password|secret|response|url/i],
    });
    request(scope);
    if (!dependencies.operation) throw new BusinessOperationError('BUSINESS_UNSUPPORTED', `No authoritative implementation is configured for ${actionId}`);
    scope.setValue('actionId', actionId);
  }, 'validate-command', { description })
    .setScopeFactory((ctx, name, args, env) => new ScopeFacade(ctx, name, args, env))
    .addFunction('Execute-Operation', async scope => {
      const ctx = request(scope);
      try {
        ctx.receipt = capture && capture.actionId === actionId
          ? await invokeProvider(dependencies.operation!, ctx.input, ctx.context, capture, dependencies)
          : validateBusinessReceipt(await dependencies.operation!(ctx.input, ctx.context));
      }
      catch (error) { throw safeBusinessFailure(error, actionId); }
      scope.setValue('acknowledgement', ctx.receipt.acknowledgement);
    }, 'execute-operation', 'Invoke the configured authoritative application operation')
    .addFunction('Build-Output', async scope => {
      const ctx = request(scope); if (!ctx.receipt) throw new BusinessOperationError('BUSINESS_RECEIPT_INVALID', 'Missing operation acknowledgement');
      scope.setValue('output', safeBusinessOutput(ctx.receipt.output));
    }, 'build-output', 'Expose safe IDs and acknowledgement, keeping response data request-local')
    .build();
}

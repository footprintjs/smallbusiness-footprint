import { providerBridge } from './providerEvidence.js';
import { BusinessOperationError } from './operations.js';
import { validateBusinessCommand } from './commandValidation.js';
import type { BusinessOperation, BusinessOperationContext } from './operations.js';
import type { ShippingInfo } from './types.js';
export type BusinessCheckoutCommand = { idempotencyKey: string; items: Array<{ productId: string; quantity: number; color?: string; size?: string }>; shipping: ShippingInfo; emailVerificationToken?: string };
export type BusinessCheckoutReceipt = { orderId: string; attemptId: string; state: string; reservationState: 'HELD' | 'COMMITTED' | 'RELEASED'; traceRunId: string; checkoutToken?: string };
/** Owns proof verification when required, server pricing, whole-cart atomic reservation, command deduplication and recovery. */
export type BusinessCheckoutPort = { reserve(command: BusinessCheckoutCommand, context: BusinessOperationContext): Promise<BusinessCheckoutReceipt> };
export function createCheckoutOperation(port: BusinessCheckoutPort): BusinessOperation {
  return providerBridge('create-order', async (input, context, enter) => {
    validateBusinessCommand('create-order', input);
    if (typeof input.idempotencyKey !== 'string' || !input.idempotencyKey || !Array.isArray(input.items) || !input.items.length || !input.shipping || typeof input.shipping !== 'object') throw new BusinessOperationError('BUSINESS_INPUT_INVALID', 'Provide a checkout command with its idempotency key');
    for (const value of input.items) { const item = value as { productId?: unknown; quantity?: unknown }; if (!item || typeof item.productId !== 'string' || !item.productId || !Number.isSafeInteger(item.quantity) || (item.quantity as number) < 1) throw new BusinessOperationError('BUSINESS_INPUT_INVALID', 'Checkout lines need product identity and positive whole quantities'); }
    const command = structuredClone(input) as BusinessCheckoutCommand;
    const reserve = port.reserve;
    if (typeof reserve === 'function') enter?.();
    const receipt = await Reflect.apply(reserve, port, [command, context]);
    // Use exactly the fields checked here, even for a host object with getters.
    const { orderId, attemptId, traceRunId, state, reservationState } = receipt ?? {};
    if (![orderId, attemptId, traceRunId, state].every(value => typeof value === 'string' && value.trim().length > 0)
      || !['HELD', 'COMMITTED', 'RELEASED'].includes(reservationState)
      || (reservationState === 'COMMITTED' && state !== 'PAID')) {
      throw new BusinessOperationError('BUSINESS_RECEIPT_INVALID', 'The checkout returned no matching durable identity');
    }
    return {
      acknowledgement: reservationState === 'COMMITTED' ? 'committed' : reservationState === 'HELD' ? 'held' : 'accepted',
      output: { orderId, attemptId, state, reservationState, traceRunId }, response: receipt,
    };
  });
}

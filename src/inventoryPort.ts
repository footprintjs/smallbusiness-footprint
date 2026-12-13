import { providerBridge } from './providerEvidence.js';
import { BusinessOperationError } from './operations.js';
import { validateBusinessCommand } from './commandValidation.js';
import type { BusinessOperation, BusinessOperationContext } from './operations.js';
export type BusinessInventoryCommand = { productId: string; sku: string; quantityChange: number; expectedRevision: number; idempotencyKey: string };
export type BusinessInventoryReceipt = { productId: string; sku: string; inventoryRevision: number; quantity: number; reservedQuantity: number };
/** Must atomically CAS inventory, preserve reservations, and deduplicate the command key. */
export type BusinessInventoryPort = { adjust(command: BusinessInventoryCommand, context: BusinessOperationContext): Promise<BusinessInventoryReceipt> };
export function createInventoryOperation(port: BusinessInventoryPort): BusinessOperation {
  return providerBridge('update-stock', async (input, context, enter) => {
    validateBusinessCommand('update-stock', input);
    if (typeof input.productId !== 'string' || !input.productId || typeof input.sku !== 'string' || !input.sku || typeof input.idempotencyKey !== 'string' || !input.idempotencyKey || !Number.isSafeInteger(input.quantityChange) || !Number.isSafeInteger(input.expectedRevision) || ((input.expectedRevision as number) < 0 || input.expectedRevision === Number.MAX_SAFE_INTEGER)) throw new BusinessOperationError('BUSINESS_INPUT_INVALID', 'Provide a stock command with its revision and idempotency key');
    const command = structuredClone(input) as BusinessInventoryCommand;
    const { productId, sku, expectedRevision } = command;
    const adjust = port.adjust;
    if (typeof adjust === 'function') enter?.();
    const receipt = await Reflect.apply(adjust, port, [command, context]);
    const { productId: confirmed, sku: item, inventoryRevision, quantity, reservedQuantity, ...extra } = receipt ?? {};
    if (confirmed !== productId || item !== sku || inventoryRevision !== expectedRevision + 1
      || !Number.isSafeInteger(quantity) || quantity < 0 || !Number.isSafeInteger(reservedQuantity) || reservedQuantity < 0) {
      throw new BusinessOperationError('BUSINESS_RECEIPT_INVALID', 'The stock operation returned no matching committed revision');
    }
    return { acknowledgement: 'committed', output: { ...extra, productId, sku, inventoryRevision, quantity, reservedQuantity } };
  });
}

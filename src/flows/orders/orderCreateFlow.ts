import type { CheckoutCapture } from '../../checkoutEvidence.js';
import { buildOperationFlow, type BusinessFlowDependencies } from '../shared/businessFlow.js';
export function createOrderCreateFlow(dependencies: BusinessFlowDependencies, t: (key: string) => string = key => key) {
  return buildOrderCreateFlow(dependencies, t);
}

export function buildOrderCreateFlow(
  dependencies: BusinessFlowDependencies, t: (key: string) => string = key => key, checkout?: CheckoutCapture,
) {
  return buildOperationFlow('create-order', dependencies, `Execute create-order for ${t('order')}`, checkout);
}

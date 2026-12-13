import type { ProviderCapture } from '../../providerEvidence.js';
import { buildOperationFlow, type BusinessFlowDependencies } from '../shared/businessFlow.js';
export function createCampaignSendBatchFlow(dependencies: BusinessFlowDependencies, t: (key: string) => string = key => key) {
  return buildCampaignSendBatchFlow(dependencies, t);
}

export function buildCampaignSendBatchFlow(
  dependencies: BusinessFlowDependencies, t: (key: string) => string = key => key, capture?: ProviderCapture,
) {
  return buildOperationFlow('send-campaign-batch', dependencies, `Execute send-campaign-batch for ${t('campaign')}`, capture);
}

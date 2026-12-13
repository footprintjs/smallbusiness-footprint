import type { ProviderCapture } from '../../providerEvidence.js';
import { buildOperationFlow, type BusinessFlowDependencies } from '../shared/businessFlow.js';
export function createCampaignScheduleFlow(dependencies: BusinessFlowDependencies, t: (key: string) => string = key => key) {
  return buildCampaignScheduleFlow(dependencies, t);
}

export function buildCampaignScheduleFlow(
  dependencies: BusinessFlowDependencies, t: (key: string) => string = key => key, capture?: ProviderCapture,
) {
  return buildOperationFlow('schedule-campaign', dependencies, `Execute schedule-campaign for ${t('campaign')}`, capture);
}

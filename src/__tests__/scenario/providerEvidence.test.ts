import { describe, expect, it, vi } from 'vitest';
import { validateExecutionEvidence } from 'footprint-blueprint/actions';
import type { BusinessOperation, BusinessProviders } from '../../operations.js';
import { createFixturePlatform, fixtureContext, fixtureScope } from '../helpers.js';

const payment = { orderId: 'order-1', attemptId: 'attempt-1', checkoutToken: 'PRIVATE_TOKEN' };
const schedule = { campaignId: 'campaign-1', scheduleAt: '2030-01-01T00:00:00Z', idempotencyKey: 'PRIVATE_KEY' };
const batch = { campaignId: 'campaign-1', idempotencyKey: 'PRIVATE_KEY', cursor: 'PRIVATE_CURSOR' };
const stock = { productId: 'p1', sku: 'p1-pink', quantityChange: -1, expectedRevision: 7, idempotencyKey: 'PRIVATE_KEY' };
const activation = { kind: 'activate', expectedVersion: 4, expectedRevision: 2, source: { kind: 'theme', id: 'theme-1' } };

const cases = [
  { action: 'process-payment', kind: 'payments', operation: 'start', input: payment },
  { action: 'schedule-campaign', kind: 'campaigns', operation: 'schedule', input: schedule },
  { action: 'send-campaign-batch', kind: 'campaigns', operation: 'sendBatch', input: batch },
  { action: 'update-stock', kind: 'inventory', operation: 'adjust', input: stock },
  { action: 'publish-storefront', kind: 'publication', operation: 'publish', input: activation },
] as const;

// One implementation can serve several ports. Its identity alone cannot select the action.
function providers(call: BusinessOperation): BusinessProviders {
  return {
    payments: { start: call },
    campaigns: { schedule: call, sendBatch: call },
    inventory: { adjust: call },
    publication: { publish: call },
  };
}

const pending = {
  acknowledgement: 'pending' as const,
  output: { status: 'PENDING', traceRunId: 'untrusted-child' },
  response: { token: 'PRIVATE_RESPONSE' },
};

describe.each(['executeAction', 'executeServiceFlow'] as const)('%s provider evidence', method => {
  const runtimeStageId = method === 'executeAction' ? 'execute-action' : 'execute-operation';

  it.each(cases)('binds $action to its own provider, scope and native run', async ({ action, kind, operation, input }) => {
    const call = vi.fn<BusinessOperation>(async () => pending);
    const platform = createFixturePlatform({ captureCause: true, providers: providers(call) });
    const result = await platform[method](fixtureContext, action, input);
    expect(result.status).toBe('success');
    expect(call).toHaveBeenCalledOnce();
    expect(call).toHaveBeenCalledWith(input, expect.objectContaining(fixtureScope));
    const capture = 'executionTrace' in result ? result.executionTrace?.causeCapture : 'causeCapture' in result ? result.causeCapture : undefined;
    const saved = JSON.parse(JSON.stringify(result.evidence ?? null));
    expect(capture?.runId).toBeTruthy();
    expect(validateExecutionEvidence(saved).valid).toBe(true);
    expect(saved).toMatchObject({
      actionId: action, runId: capture?.runId, engineRunId: capture?.runId, scope: fixtureScope,
      coverage: { values: 'metadata-only' }, outcome: { status: 'succeeded' },
    });
    const observed = { kind, operation, runtimeStageId };
    expect(saved.observations).toEqual([observed]);
    expect(saved.effects).toEqual([{ ...observed, phase: 'acknowledged' }]);
    expect(saved.links).toEqual([]);
    expect(JSON.stringify(saved)).not.toMatch(/PRIVATE|untrusted-child|order-1|attempt-1|campaign-1|p1-pink|theme-1/);
  });

  it.each(['missing', 'rejected', 'malformed'] as const)('keeps a %s payment reply unknown without retrying', async mode => {
    const start = vi.fn<BusinessOperation>(async () => {
      if (mode === 'rejected') throw new Error('PRIVATE_ERROR');
      if (mode === 'missing') return undefined as never;
      return { acknowledgement: 'committed', output: [] as never };
    });
    const platform = createFixturePlatform({ captureCause: true, providers: { payments: { start } } });
    const result = await platform[method](fixtureContext, 'process-payment', payment);
    expect(start).toHaveBeenCalledOnce();
    expect(result.status).toBe('error');
    const observed = { kind: 'payments', operation: 'start', runtimeStageId };
    expect(result.evidence?.observations).toEqual([observed]);
    expect(result.evidence?.effects).toEqual([{ ...observed, phase: 'unknown' }]);
    expect(result.evidence?.outcome.status).toBe('failed');
    expect(result.evidence?.links).toEqual([]);
    expect(JSON.stringify(result)).not.toContain('PRIVATE');
  });

  it('never attributes a configured port to an opaque override, even with the same function', async () => {
    const call = vi.fn<BusinessOperation>(async () => pending);
    const platform = createFixturePlatform({
      captureCause: true, providers: providers(call), operations: { 'send-campaign-batch': call },
    });
    const result = await platform[method](fixtureContext, 'send-campaign-batch', batch);
    expect(result.status).toBe('success');
    expect(call).toHaveBeenCalledOnce();
    expect(result.evidence?.observations ?? []).toEqual([]);
    expect(result.evidence?.effects ?? []).toEqual([]);
    expect(result.evidence?.links ?? []).toEqual([]);
  });

  it('does not infer a payment attempt when input validation or the store binding rejects it', async () => {
    const start = vi.fn<BusinessOperation>(async () => pending);
    const platform = createFixturePlatform({ captureCause: true, providers: { payments: { start } } });
    const result = await platform[method](fixtureContext, 'process-payment', { ...payment, checkoutToken: '' });
    expect(result.status).toBe('error');
    expect(result.evidence?.observations ?? []).toEqual([]);
    expect(result.evidence?.effects ?? []).toEqual([]);
    const other = { ...fixtureContext, unitId: 'other-shop' };
    if (method === 'executeAction') await expect(platform.executeAction(other, 'process-payment', payment)).rejects.toThrow();
    else expect((await platform.executeServiceFlow(other, 'process-payment', payment)).status).toBe('error');
    expect(start).not.toHaveBeenCalled();
  });

  it('keeps provider facts off by default and refuses command-level opt-in', async () => {
    const call = vi.fn<BusinessOperation>(async () => pending);
    const platform = createFixturePlatform({ providers: providers(call) });
    const result = await platform[method](fixtureContext, 'schedule-campaign', schedule);
    expect(result.status).toBe('success');
    expect(result.evidence?.observations ?? []).toEqual([]);
    expect(result.evidence?.effects ?? []).toEqual([]);
    const forged = await platform[method](fixtureContext, 'schedule-campaign', { ...schedule, captureCause: true });
    expect(forged.status).toBe('error');
    expect(forged.evidence?.observations ?? []).toEqual([]);
    expect(forged.evidence?.effects ?? []).toEqual([]);
    expect(call).toHaveBeenCalledOnce();
  });
});

import { describe, expect, it, vi } from 'vitest';
import { FlowChartExecutor } from 'footprintjs';
import { createBusinessOperationFlow, type BusinessRequest } from '../businessFlow.js';

function prepared() {
  const row: BusinessRequest = {
    input: { recipient: 'private-contact' },
    context: { tenantId: 't1', unitId: 'u1', businessType: 'chocolate-shop' },
  };
  const operation = vi.fn(async () => ({
    acknowledgement: 'accepted' as const,
    output: { outcome: 'accepted', recipient: 'private-contact' },
    response: { payload: 'private-response' },
  }));
  const requests = new Map([['ref-1', row]]);
  const chart = createBusinessOperationFlow('notify', { requests, operation });
  return { chart, operation, row };
}

describe('direct prepared business operations', () => {
  it('runs the public chart with the private request and keeps the private receipt off the record', async () => {
    const { chart, operation, row } = prepared();
    const run = new FlowChartExecutor(chart);
    await run.run({ input: { requestRef: 'ref-1' } });
    const result = run.getSnapshot({ redact: true });
    expect(operation).toHaveBeenCalledExactlyOnceWith(row.input, row.context);
    expect(result.sharedState).toEqual({
      acknowledgement: 'accepted', actionId: 'notify', output: { outcome: 'accepted' },
    });
    expect(JSON.stringify(result)).not.toMatch(/private-contact|private-response/);
    expect(row.receipt?.response).toEqual({ payload: 'private-response' });
  });

  it('allows a fresh executor to use the registered context and keeps caller redactions', async () => {
    const { chart, operation } = prepared();
    const run = new FlowChartExecutor(chart, { initialContext: { input: { requestRef: 'ref-1' } } });
    run.setRedactionPolicy({ keys: ['input', 'actionId'] });
    await run.run();
    expect(operation).toHaveBeenCalledOnce();
    const saved = run.getSnapshot({ redact: true });
    expect(saved.sharedState?.actionId).not.toBe('notify');
    expect(JSON.stringify(saved)).not.toMatch(/private-contact|private-response|ref-1/);
  });

  it.each([{}, { requestRef: 'missing' }, { requestRef: 'ref-1', recipient: 'unexpected' }])(
    'refuses missing, stale and raw requests before invoking any adapter',
    async input => {
      const { chart, operation } = prepared();
      await expect(new FlowChartExecutor(chart).run({ input })).rejects.toMatchObject({ code: 'BUSINESS_INPUT_INVALID' });
      expect(operation).not.toHaveBeenCalled();
    },
  );

  it('does not let an argument override a trusted context', async () => {
    const { chart, operation } = prepared();
    const run = new FlowChartExecutor(chart, { initialContext: { input: { requestRef: 'ref-1' } } });
    await expect(run.run({ input: { requestRef: 'other' } })).rejects.toMatchObject({ code: 'BUSINESS_INPUT_INVALID' });
    expect(operation).not.toHaveBeenCalled();
  });
});

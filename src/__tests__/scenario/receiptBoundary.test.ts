import { describe, expect, it, vi } from 'vitest';
import { createCheckoutOperation, type BusinessCheckoutReceipt } from '../../checkoutPort.js';
import { createFixturePlatform, fixtureContext, validCheckout } from '../helpers.js';

const held = {
  orderId: 'order', attemptId: 'attempt', state: 'RESERVED', traceRunId: 'source', reservationState: 'HELD',
} as const;

describe.each(['executeAction', 'executeServiceFlow'] as const)('%s receipt boundary', method => {
  it.each([
    { state: undefined }, { state: '   ' }, { orderId: 42 }, { attemptId: '' }, { traceRunId: ' ' },
    { reservationState: 'COMMITTED', state: 'PENDING' },
  ])('withholds acknowledgement for a malformed checkout %j', async fields => {
    const reserve = vi.fn(async () => ({ ...held, ...fields } as BusinessCheckoutReceipt));
    const platform = createFixturePlatform({ captureCause: true, operations: { 'create-order': createCheckoutOperation({ reserve }) } });
    const result = await platform[method](fixtureContext, 'create-order', validCheckout);
    expect(reserve).toHaveBeenCalledOnce();
    expect(result.status).toBe('error');
    expect(result.evidence?.effects).toEqual([expect.objectContaining({ phase: 'unknown', operation: 'reserve' })]);
    expect(result.evidence?.links).toEqual([]);
  });

  it('uses only the reservation state it checked', async () => {
    let reads = 0;
    const reserve = async () => ({
      ...held, state: 'PENDING',
      get reservationState(): 'HELD' | 'COMMITTED' { return ++reads === 1 ? 'HELD' : 'COMMITTED'; },
    });
    const platform = createFixturePlatform({ captureCause: true, operations: { 'create-order': createCheckoutOperation({ reserve }) } });
    const result = await platform[method](fixtureContext, 'create-order', validCheckout);
    expect(reads).toBe(1);
    expect(result.status).toBe('success');
    expect(JSON.stringify(result.result)).toContain('HELD');
    expect(JSON.stringify(result.result)).not.toContain('COMMITTED');
  });

  it('reads the generic receipt fields once and never opens a private response by default', async () => {
    const reads = { acknowledgement: 0, output: 0, response: 0 };
    const reserve = async () => ({
      get acknowledgement(): 'held' { reads.acknowledgement++; return 'held'; },
      get output() { reads.output++; return { status: 'HELD' }; },
      get response(): never { reads.response++; throw new Error('private response'); },
    });
    const platform = createFixturePlatform({ captureCause: true, providers: { checkout: { reserve } } });
    const result = await platform[method](fixtureContext, 'create-order', validCheckout);
    expect(result.status).toBe('success');
    expect(reads).toEqual({ acknowledgement: 1, output: 1, response: 0 });
  });
});

it('preserves an acknowledgement when an explicitly requested private response throws', async () => {
  const response = vi.fn(() => { throw new Error('PRIVATE_RESPONSE'); });
  const reserve = vi.fn(async () => ({
    acknowledgement: 'held' as const, output: { status: 'HELD' },
    get response() { return response(); },
  }));
  const shop = createFixturePlatform({ captureCause: true, includeResponse: true, providers: { checkout: { reserve } } });
  const result = await shop.executeServiceFlow(fixtureContext, 'create-order', validCheckout);
  expect(result.status).toBe('success');
  expect(result.acknowledgement).toBe('held');
  expect(result.result).toEqual({ status: 'HELD' });
  expect(result.evidence?.effects).toEqual([expect.objectContaining({ phase: 'acknowledged' })]);
  expect(result.observationError).toMatch(/response/i);
  expect(result).not.toHaveProperty('response');
  expect(JSON.stringify(result)).not.toContain('PRIVATE_RESPONSE');
  expect(response).toHaveBeenCalledOnce();
  expect(reserve).toHaveBeenCalledOnce();
});

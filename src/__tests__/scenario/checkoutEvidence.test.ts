import { describe, expect, it, vi } from 'vitest';
import { validateExecutionEvidence } from 'footprint-blueprint/actions';
import { createCheckoutOperation } from '../../checkoutPort.js';
import { createFixturePlatform, fixtureContext, fixtureScope, validCheckout } from '../helpers.js';

const typedReply = {
  orderId: 'order-1', attemptId: 'attempt-1', state: 'RESERVED', reservationState: 'HELD' as const,
  traceRunId: 'untrusted-trace-id', checkoutToken: 'PRIVATE_TOKEN',
};

describe.each(['executeAction', 'executeServiceFlow'] as const)('%s checkout reservation evidence', method => {
  const runtimeStageId = method === 'executeAction' ? 'execute-action' : 'execute-operation';
  const observed = { kind: 'checkout', operation: 'reserve', runtimeStageId };

  it('leaves new evidence off by default without changing existing service recording', async () => {
    const platform = createFixturePlatform({ providers: { checkout: { reserve: async () => ({ acknowledgement: 'held', output: {} }) } } });
    const result = await platform[method](fixtureContext, 'create-order', validCheckout);
    expect(result.status).toBe('success');
    if ('executionTrace' in result) {
      expect(result.executionTrace?.causeCapture).toBeUndefined();
      expect(result.evidence?.observations).toEqual([]);
      expect(result.evidence?.effects).toEqual([]);
    } else {
      expect('causeCapture' in result && result.causeCapture?.runId).toBeTruthy();
      expect(result.evidence).toBeUndefined();
    }
  });

  it('binds one actual reserve and its acknowledgement to this run, without inferring a payment', async () => {
    const reserve = vi.fn(async () => typedReply);
    const platform = createFixturePlatform({ captureCause: true, operations: { 'create-order': createCheckoutOperation({ reserve }) } });
    const result = await platform[method](fixtureContext, 'create-order', validCheckout);
    expect(result.status).toBe('success');
    expect(reserve).toHaveBeenCalledOnce();
    const capture = 'executionTrace' in result ? result.executionTrace?.causeCapture : 'causeCapture' in result ? result.causeCapture : undefined;
    const snapshot = 'executionTrace' in result ? result.executionTrace?.executionSnapshot : 'executionSnapshot' in result ? result.executionSnapshot : undefined;
    const saved = JSON.parse(JSON.stringify(result.evidence ?? null));
    expect(capture?.runId).toBeTruthy();
    expect(snapshot).toMatchObject({ runId: capture?.runId, writeProvenance: 'reads-prefix' });
    expect(validateExecutionEvidence(saved).valid).toBe(true);
    expect(saved).toMatchObject({ runId: capture?.runId, engineRunId: capture?.runId, scope: fixtureScope,
      actionId: 'create-order', outcome: { status: 'succeeded' }, coverage: { values: 'metadata-only' } });
    expect(saved.observations).toEqual([observed]);
    expect(saved.effects).toEqual([{ ...observed, phase: 'acknowledged' }]);
    expect(saved.links).toEqual([]);
    expect(JSON.stringify(saved)).not.toMatch(/PRIVATE|command-key|untrusted-trace-id|order-1|attempt-1/);
  });

  it.each(['missing', 'reject'] as const)('records %s replies as unknown, without retrying', async mode => {
    const reserve = vi.fn(async () => {
      if (mode === 'reject') throw new Error('PRIVATE provider details');
      return undefined as never;
    });
    const platform = createFixturePlatform({ captureCause: true, providers: { checkout: { reserve } } });
    const result = await platform[method](fixtureContext, 'create-order', validCheckout);
    expect(result.status).toBe('error');
    expect(reserve).toHaveBeenCalledOnce();
    expect(result.evidence?.observations).toEqual([observed]);
    expect(result.evidence?.effects).toEqual([{ ...observed, phase: 'unknown' }]);
    expect(result.evidence?.outcome.status).toBe('failed');
    expect(JSON.stringify(result)).not.toMatch(/PRIVATE|command-key/);
  });

  it('does not invent a reserve for an opaque override or rejected input', async () => {
    const reserve = vi.fn();
    const operation = vi.fn(async () => ({ acknowledgement: 'held' as const, output: { traceRunId: 'untrusted-trace-id' } }));
    const platform = createFixturePlatform({ captureCause: true, providers: { checkout: { reserve } }, operations: { 'create-order': operation } });
    for (const input of [validCheckout, { ...validCheckout, items: [] }]) {
      const result = await platform[method](fixtureContext, 'create-order', input);
      expect(result.evidence?.observations ?? []).toEqual([]);
      expect(result.evidence?.effects ?? []).toEqual([]);
      expect(result.evidence?.links ?? []).toEqual([]);
    }
    expect(operation).toHaveBeenCalledOnce();
    expect(reserve).not.toHaveBeenCalled();
  });
});

describe.each(['executeAction', 'executeServiceFlow'] as const)('%s provider observation bounds', method => {
  it('an invalid typed receipt leaves the effect unknown, with a single call and no child link', async () => {
    const reserve = vi.fn(async () => ({ ...typedReply, reservationState: 'COMMITTED' as const, state: 'PENDING' }));
    const platform = createFixturePlatform({ captureCause: true, operations: { 'create-order': createCheckoutOperation({ reserve }) } });
    const result = await platform[method](fixtureContext, 'create-order', validCheckout);
    expect(reserve).toHaveBeenCalledOnce();
    expect(result.status).toBe('error');
    expect(result.evidence?.effects.map(e => e.phase)).toEqual(['unknown']);
    expect(result.evidence?.links).toEqual([]);
    expect(JSON.stringify(result.evidence)).not.toContain('untrusted-trace-id');
  });

  it('does not record an invocation when the typed checkout port fails before entry', async () => {
    const bridge = createCheckoutOperation({ get reserve(): never { throw new Error('PRIVATE setup'); } });
    const platform = createFixturePlatform({ captureCause: true, operations: { 'create-order': bridge } });
    const result = await platform[method](fixtureContext, 'create-order', validCheckout);
    expect(result.status).toBe('error');
    expect(result.evidence?.observations).toEqual([]);
    expect(result.evidence?.effects).toEqual([]);
    expect(JSON.stringify(result)).not.toContain('PRIVATE');
  });

  it('ties concurrent replies to separate runs without giving the provider an evidence writer', async () => {
    const entered = Promise.withResolvers<void>(), finish = Promise.withResolvers<void>();
    const reserve = vi.fn(async input => {
      if (input.idempotencyKey === 'pending') {
        entered.resolve();
        await finish.promise;
        throw new Error('PRIVATE rejection');
      }
      return { acknowledgement: 'pending' as const, output: {}, response: { token: 'PRIVATE' } };
    });
    const platform = createFixturePlatform({ captureCause: true, providers: { checkout: { reserve } } });
    const pending = platform[method](fixtureContext, 'create-order', { ...validCheckout, idempotencyKey: 'pending' });
    await entered.promise;
    let other;
    try { other = await platform[method](fixtureContext, 'create-order', validCheckout); }
    finally { finish.resolve(); }
    const failed = await pending;
    expect(failed.evidence?.effects.map(e => e.phase)).toEqual(['unknown']);
    expect(other.evidence?.effects.map(e => e.phase)).toEqual(['acknowledged']);
    expect(other.evidence?.runId).not.toBe(failed.evidence?.runId);
    expect(reserve.mock.calls.map(call => call.length)).toEqual([2, 2]);
    expect(JSON.stringify([failed.evidence, other.evidence])).not.toContain('PRIVATE');
  });

  it('cannot use a command to opt into capture or a mismatched store to invoke the provider', async () => {
    const reserve = vi.fn(async () => ({ acknowledgement: 'pending' as const, output: {} }));
    const platform = createFixturePlatform({ providers: { checkout: { reserve } } });
    const result = await platform[method](fixtureContext, 'create-order', { ...validCheckout, captureCause: true });
    expect(result.status).toBe('error');
    expect(result.evidence?.observations ?? []).toEqual([]);
    expect(result.evidence?.effects ?? []).toEqual([]);
    const anotherStore = { ...fixtureContext, tenantId: 'other-shop' };
    if (method === 'executeAction') await expect(platform.executeAction(anotherStore, 'create-order', validCheckout)).rejects.toThrow();
    else expect((await platform.executeServiceFlow(anotherStore, 'create-order', validCheckout)).status).toBe('error');
    expect(reserve).not.toHaveBeenCalled();
  });
});

it('a custom builder cannot turn an unrelated operation into evidence of the configured reserve', async () => {
  const { createBusinessOperationFlow } = await import('../../flows/shared/businessFlow.js');
  const reserve = vi.fn();
  const replacement = vi.fn(async () => ({ acknowledgement: 'pending' as const, output: {} }));
  const platform = createFixturePlatform({
    captureCause: true, providers: { checkout: { reserve } },
    flowRegistry: { 'create-order': { default: deps => createBusinessOperationFlow('create-order', { ...deps, operation: replacement }) } },
  });
  const result = await platform.executeServiceFlow(fixtureContext, 'create-order', validCheckout);
  expect(result.status).toBe('success');
  expect(reserve).not.toHaveBeenCalled();
  expect(replacement).toHaveBeenCalledOnce();
  expect(result.evidence?.observations ?? []).toEqual([]);
  expect(result.evidence?.effects ?? []).toEqual([]);
});

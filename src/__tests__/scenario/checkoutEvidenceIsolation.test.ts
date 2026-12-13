import { expect, it, vi } from 'vitest';
import { createBusinessServiceRegistry } from '../../flows/businessServiceComposer.js';
import { createBusinessOperationFlow, type BusinessFlowDependencies, type BusinessRequest } from '../../flows/shared/businessFlow.js';
import { createFixturePlatform, fixtureContext, fixtureScope, validCheckout } from '../helpers.js';

const held = { acknowledgement: 'held' as const, output: {} };
const observed = { kind: 'checkout', operation: 'reserve', runtimeStageId: 'execute-operation' };

// A provider or another builder can see the existing request store. No entry
// should give it the ability to add evidence for itself or a concurrent run.
function probe(requests: BusinessFlowDependencies['requests']) {
  type Entry = BusinessRequest & { checkout?: { reporter: { observe: (fact: typeof observed) => void } } };
  return [...(requests as Map<string, Entry>).values()].map(entry => {
    entry.checkout?.reporter.observe(observed);
    return Reflect.ownKeys(entry).sort();
  });
}

it.each(['provider', 'opaque override'] as const)('isolates the writer from a method-form %s on overlapping orders', async mode => {
  const entered = Promise.withResolvers<void>(), finish = Promise.withResolvers<void>();
  const calls: { sameOperation: boolean; arity: number; keys: PropertyKey[] }[] = [];
  let entries: PropertyKey[][] = [];
  const checkout = {
    async reserve(this: BusinessFlowDependencies, input: Readonly<Record<string, unknown>>) {
      calls.push({ sameOperation: this.operation === checkout.reserve, arity: arguments.length, keys: Reflect.ownKeys(this).sort() });
      if (input.idempotencyKey === 'pending') {
        entered.resolve();
        await finish.promise;
      } else {
        entries = probe(this.requests);
      }
      return held;
    },
  };
  const platform = createFixturePlatform({
    captureCause: true, providers: { checkout },
    ...(mode === 'provider' ? {} : { operations: { 'create-order': checkout.reserve } }),
  });
  const pending = platform.executeServiceFlow(fixtureContext, 'create-order', { ...validCheckout, idempotencyKey: 'pending' });
  await entered.promise;
  let second;
  try { second = await platform.executeServiceFlow(fixtureContext, 'create-order', validCheckout); }
  finally { finish.resolve(); }
  const first = await pending;
  for (const result of [first, second]) {
    expect(result.status).toBe('success');
    expect(result.evidence?.observations).toEqual(mode === 'provider' ? [observed] : []);
    expect(result.evidence?.effects).toEqual(mode === 'provider' ? [{ ...observed, phase: 'acknowledged' }] : []);
  }
  expect(entries).toEqual([['context', 'input'], ['context', 'input']]);
  expect(calls).toEqual(Array(2).fill({ sameOperation: true, arity: 2, keys: ['operation', 'requests'] }));
});

it('keeps the writer out of a pending request visible to a sibling builder', async () => {
  const entered = Promise.withResolvers<void>(), finish = Promise.withResolvers<void>();
  let entries: PropertyKey[][] = [];
  const platform = createFixturePlatform({
    captureCause: true, providers: { checkout: { async reserve() { entered.resolve(); await finish.promise; return held; } } },
    flowRegistry: { 'create-product': { default(deps) {
      entries = probe(deps.requests);
      return createBusinessOperationFlow('create-product', deps);
    } } },
  });
  const pending = platform.executeServiceFlow(fixtureContext, 'create-order', validCheckout);
  await entered.promise;
  let product;
  try { product = await platform.executeServiceFlow(fixtureContext, 'create-product', { name: 'Dress', basePrice: 20 }); }
  finally { finish.resolve(); }
  const order = await pending;
  expect(product.status).toBe('success');
  expect(order.evidence?.observations).toEqual([observed]);
  expect(entries).toEqual([['context', 'input']]);
});

it.each(['platform', 'standalone'] as const)('uses a single %s override snapshot for dispatch and attribution', async mode => {
  const override = vi.fn(async () => held);
  const reserve = vi.fn(async () => held);
  const operations = {
    get 'create-order'() {
      Reflect.deleteProperty(this, 'create-order');
      return override;
    },
  };
  const config = { captureCause: true, operations, providers: { checkout: { reserve } } };
  const context = { ...fixtureScope, businessType: 'kids-boutique' };
  const platform = mode === 'platform' ? createFixturePlatform(config) : undefined;
  const results = platform ? [
    await platform.executeAction(fixtureContext, 'create-order', validCheckout),
    await platform.executeServiceFlow(fixtureContext, 'create-order', validCheckout),
  ] : [
    await createBusinessServiceRegistry(undefined, {
      ...config, scope: fixtureScope, prepare: async (_, input) => ({ input, context }),
    }).executeService('create-order', validCheckout, context),
  ];
  for (const result of results) {
    expect(result.status).toBe('success');
    expect(result.evidence?.observations).toEqual([]);
    expect(result.evidence?.effects).toEqual([]);
  }
  expect(override).toHaveBeenCalledTimes(results.length);
  expect(reserve).not.toHaveBeenCalled();
});

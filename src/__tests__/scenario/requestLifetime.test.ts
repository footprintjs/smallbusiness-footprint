import { describe, expect, it, vi } from 'vitest';
import { createBusinessServiceRegistry } from '../../flows/businessServiceComposer.js';
import { createBusinessOperationFlow, type BusinessFlowDependencies } from '../../flows/shared/businessFlow.js';
import { fixtureScope } from '../helpers.js';

const context = { ...fixtureScope, businessType: 'kids-boutique' };
const action = 'create-product';
const setupError = new Error('fixture setup failed');
const command = { name: 'private', basePrice: 50 };

describe('prepared service request lifetime', () => {
  it('keeps no cloned input after repeated builder failures', async () => {
    const operation = vi.fn();
    let requests: Map<string, unknown>;
    const registry = createBusinessServiceRegistry(undefined, {
      scope: fixtureScope, prepare: async (_, input) => ({ input, context }),
      operations: { [action]: operation },
      flowRegistry: { [action]: { default(deps) {
        requests = deps.requests as Map<string, unknown>;
        throw setupError;
      } } },
    });
    for (let i = 0; i < 3; i++) {
      await expect(registry.executeService(action, command, context)).rejects.toBe(setupError);
      expect(requests!.size).toBe(0);
    }
    expect(operation).not.toHaveBeenCalled();
  });

  it('a sibling setup failure leaves exactly the running request until it settles', async () => {
    const started = Promise.withResolvers<void>(), done = Promise.withResolvers<void>();
    let requests: Map<string, unknown>;
    let builds = 0;
    const registry = createBusinessServiceRegistry(undefined, {
      scope: fixtureScope, prepare: async (_, input) => ({ input, context }),
      operations: { [action]: async input => {
        started.resolve();
        await done.promise;
        return { acknowledgement: 'committed', output: { productId: input.name } };
      } },
      flowRegistry: { [action]: { default(deps: BusinessFlowDependencies) {
        requests = deps.requests as Map<string, unknown>;
        if (++builds > 1) throw setupError;
        return createBusinessOperationFlow(action, deps);
      } } },
    });
    const running = registry.executeService(action, { ...command, name: 'first' }, context);
    try {
      await started.promise;
      const before = [...requests!.keys()];
      expect(before).toHaveLength(1);
      await expect(registry.executeService(action, command, context)).rejects.toBe(setupError);
      expect([...requests!.keys()]).toEqual(before);
    } finally {
      done.resolve();
      await running;
    }
    expect((await running).result).toEqual({ productId: 'first' });
    expect(requests!.size).toBe(0);
  });
});

it('does not share pending commands with charts built for display', async () => {
  const started = Promise.withResolvers<void>(), done = Promise.withResolvers<void>();
  const stores: BusinessFlowDependencies['requests'][] = [];
  const registry = createBusinessServiceRegistry(undefined, {
    scope: fixtureScope,
    prepare: async (_, input) => ({ input, context }),
    operations: { [action]: async () => {
      started.resolve();
      await done.promise;
      return { acknowledgement: 'committed', output: {} };
    } },
    flowRegistry: { [action]: { default(deps) {
      stores.push(deps.requests);
      return createBusinessOperationFlow(action, deps);
    } } },
  });
  const running = registry.executeService(action, command, context);
  await started.promise;
  try {
    const [ref] = (stores[0] as Map<string, unknown>).keys();
    expect(stores[0].get(ref)).toBeDefined();
    registry.getFlow(action);
    registry.getTypedFlow(action, context.businessType);
    registry.describeService(action);
    expect(stores).toHaveLength(4);
    for (const display of stores.slice(1)) expect(display.get(ref)).toBeUndefined();
  } finally {
    done.resolve();
    await running;
  }
});

import { describe, expect, it, vi } from 'vitest';
import { createInventoryOperation } from '../../inventoryPort.js';
import { createPublicationOperation } from '../../publicationPort.js';
import { createFixturePlatform, fixtureContext, fixtureScope } from '../helpers.js';

const stock = {
  productId: 'p1', sku: 'p1-pink', quantityChange: -1, expectedRevision: 7, idempotencyKey: 'PRIVATE_KEY',
};
const activation = {
  kind: 'activate', expectedVersion: 4, expectedRevision: 2, source: { kind: 'theme', id: 'PRIVATE_THEME' },
};

const bridges = [
  {
    action: 'update-stock', kind: 'inventory', operation: 'adjust', command: stock,
    invalid: { ...stock, expectedRevision: Number.MAX_SAFE_INTEGER },
    create(valid: boolean) {
      const adjust = vi.fn(async () => ({
        productId: stock.productId, sku: stock.sku, inventoryRevision: valid ? 8 : 7,
        quantity: 3, reservedQuantity: 2, privateNote: 'PRIVATE_STOCK',
      }));
      const port = { adjust };
      return { port, call: adjust, bridge: createInventoryOperation(port) };
    },
  },
  {
    action: 'publish-storefront', kind: 'publication', operation: 'publish', command: activation,
    invalid: { ...activation, source: { kind: 'template', id: 'PRIVATE_TEMPLATE' } },
    create(valid: boolean) {
      const publish = vi.fn(async () => ({
        config: {
          version: 5,
          publication: {
            storeId: valid ? fixtureScope.unitId : 'other-store', revision: 5, publishedAt: '2030-01-01T00:00:00Z',
          },
        },
        source: { revision: 3 }, traceRunId: 'unverified-child', privateNote: 'PRIVATE_PUBLICATION',
      }));
      const port = { publish };
      return { port, call: publish, bridge: createPublicationOperation(port) };
    },
  },
] as const;

describe.each(['executeAction', 'executeServiceFlow'] as const)('%s typed provider boundaries', method => {
  const runtimeStageId = method === 'executeAction' ? 'execute-action' : 'execute-operation';

  describe.each(bridges)('$action', ({ action, kind, operation, command, invalid, create }) => {
    const observed = { kind, operation, runtimeStageId };

    it.each([true, false])('observes one call and checks the matching receipt (valid = %s)', async valid => {
      const { port, call, bridge } = create(valid);
      const platform = createFixturePlatform({ captureCause: true, operations: { [action]: bridge } });
      const result = await platform[method](fixtureContext, action, command);
      expect(call).toHaveBeenCalledOnce();
      expect(call.mock.contexts[0]).toBe(port);
      expect(call).toHaveBeenCalledWith(command, expect.objectContaining(fixtureScope));
      expect(result.status).toBe(valid ? 'success' : 'error');
      expect(result.evidence?.actionId).toBe(action);
      expect(result.evidence?.observations).toEqual([observed]);
      expect(result.evidence?.effects).toEqual([{ ...observed, phase: valid ? 'acknowledged' : 'unknown' }]);
      expect(result.evidence?.links).toEqual([]);
      expect(JSON.stringify(result.evidence)).not.toMatch(/PRIVATE|p1-pink|unverified-child|other-store/);
    });

    it('does not report entry when the typed command fails validation or the port lookup throws', async () => {
      const lookup = vi.fn((): never => { throw new Error('PRIVATE_LOOKUP'); });
      const providers = kind === 'inventory'
        ? { inventory: { adjust: createInventoryOperation({ get adjust() { return lookup(); } }) } }
        : { publication: { publish: createPublicationOperation({ get publish() { return lookup(); } }) } };
      const platform = createFixturePlatform({ captureCause: true, providers });
      for (const input of [invalid, command]) {
        const result = await platform[method](fixtureContext, action, input);
        expect(result.status).toBe('error');
        expect(lookup).toHaveBeenCalledTimes(input === invalid ? 0 : 1);
        expect(result.evidence?.observations ?? []).toEqual([]);
        expect(result.evidence?.effects ?? []).toEqual([]);
        expect(JSON.stringify(result)).not.toMatch(/PRIVATE_LOOKUP|PRIVATE_KEY|PRIVATE_THEME|PRIVATE_TEMPLATE/);
      }
    });
  });
});

describe.each(['executeAction', 'executeServiceFlow'] as const)('%s immutable comparison targets', method => {
  it.each(['inventory', 'publication'])('does not let a %s port rewrite its expected revision', async kind => {
    const operations = {
      'update-stock': createInventoryOperation({ async adjust(command) {
        command.expectedRevision = 50;
        return { productId: stock.productId, sku: stock.sku, inventoryRevision: 51, quantity: 0, reservedQuantity: 0 };
      } }),
      'publish-storefront': createPublicationOperation({ async publish(command) {
        command.expectedVersion = 50;
        return {
          config: { version: 51, publication: { revision: 51, storeId: fixtureScope.unitId, publishedAt: '2030-01-01T00:00:00Z' } },
          source: { revision: 3 }, traceRunId: 'unverified-child',
        };
      } }),
    };
    const shop = createFixturePlatform({ captureCause: true, operations });
    const result = kind === 'inventory'
      ? await shop[method](fixtureContext, 'update-stock', stock)
      : await shop[method](fixtureContext, 'publish-storefront', activation);
    expect(result.status).toBe('error');
    expect(result.evidence?.effects).toEqual([expect.objectContaining({ kind, phase: 'unknown' })]);
  });
});

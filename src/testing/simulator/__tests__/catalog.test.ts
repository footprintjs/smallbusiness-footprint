import { describe, it, expect, vi } from 'vitest';
import { createCommerceSimulator, type CommerceOperation } from '../index.js';
import { explainResponse } from '../ui.js';

const sample = (run = vi.fn()): CommerceOperation<unknown> => ({
  category: 'store', service: 'Orders', api: 'Place order',
  cases: [{ id: 'bad-order', fault: 'http-400', run }, { id: 'server-error', fault: 'http-500', run }],
});

describe('commerce practice', () => {
  it('offers only the registered faults and dispatches the selected port once', async () => {
    const run = vi.fn(fault => ({ observedStatus: fault.status }));
    const service = sample(run);
    const sim = createCommerceSimulator([service]);
    expect(sim.catalog.map(row => row.id)).toEqual(['bad-order', 'server-error']);
    expect(JSON.stringify(sim.catalog)).not.toContain('run');
    expect(sim.catalog[0].label).toContain('400');
    expect(Object.isFrozen(sim.catalog[0])).toBe(true);
    await expect(sim.run('server-error')).resolves.toEqual({ observedStatus: 500 });
    expect(run).toHaveBeenCalledOnce();
    expect(Object.isFrozen(run.mock.calls[0][0])).toBe(true);
  });
  it('cannot substitute an endpoint or choose a different status', async () => {
    const run = vi.fn();
    const sim = createCommerceSimulator([sample(run)]);
    for (const input of [null, 'https://example.invalid', { id: 'bad-order', status: 401 }, 'http-401']) {
      await expect(sim.run(input)).rejects.toThrow('Unknown simulation');
    }
    expect(run).not.toHaveBeenCalled();
  });
  it('refuses ambiguous or unrecognised registrations', () => {
    const order = sample();
    expect(() => createCommerceSimulator([order, order])).toThrow();
    expect(() => createCommerceSimulator([{ ...order, category: 'constructor' as never }])).toThrow();
    for (const fault of ['constructor', '__proto__', 'http-999']) {
      expect(() => createCommerceSimulator([{ ...order, cases: [{ ...order.cases[0], fault: fault as never }] }])).toThrow();
    }
  });
  it('shows the observed response even when a different error was requested', async () => {
    const sim = createCommerceSimulator([sample(vi.fn(() => ({ observedStatus: 500 })))]);
    const reply = await sim.run('bad-order') as { observedStatus: number };
    expect(explainResponse(reply.observedStatus)).toMatchObject({ title: 'Service error', evidence: 'HTTP 500' });
  });
  it('does not infer a response from a request or a payment from a response', () => {
    for (const status of [null, undefined, '500', false, 0, 99, 600, 400.1, NaN]) {
      expect(explainResponse(status).title).toBe('Response unknown');
    }
    expect(explainResponse(400).title).toBe('Request rejected');
    expect(explainResponse(200).title).toBe('Reply received');
  });
});

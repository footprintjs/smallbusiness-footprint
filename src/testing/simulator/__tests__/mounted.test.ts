import { afterEach, expect, it, vi } from 'vitest';
import { mountCommerceSimulator } from '../ui.js';

// Only the DOM surface used by the controls. Mounted handlers and host callbacks are real.
class Control {
  value = '';
  textContent = '';
  disabled = false;
  onclick?: () => Promise<void>;
  children: Control[] = [];
  append(...nodes: Control[]) { this.children.push(...nodes); }
  replaceChildren(...nodes: Control[]) {
    this.children = nodes;
    this.value = nodes[0]?.value ?? '';
  }
  attachShadow() { return this; }
  setAttribute() {}
  remove() {}
}
afterEach(() => { vi.unstubAllGlobals(); });

it.each(['no reply', 'interrupted'])('clears a saved order before a same-case rerun with %s', async outcome => {
  const nodes: Control[] = [];
  vi.stubGlobal('document', { createElement() {
    const node = new Control();
    nodes.push(node);
    return node;
  } });
  vi.stubGlobal('Option', class {
    constructor(readonly text: string, readonly value: string) {}
  });
  const pending = Promise.withResolvers<void>();
  let order: string | undefined;
  const runs: string[] = [];
  const dispose = mountCommerceSimulator(new Control() as unknown as HTMLElement, {
    catalog: [{ category: 'store', service: 'Orders', api: 'Checkout',
      id: 'retry', fault: 'timeout', label: 'Timed out' }],
    clear: () => { order = undefined; },
    async run(id) {
      runs.push(id);
      if (runs.length === 1) {
        order = 'first order';
        return;
      }
      await pending.promise;
      if (outcome === 'interrupted') throw Error('offline');
      return { observedStatus: null };
    },
  });
  const launch = nodes.find(node => node.textContent === 'Run simulation')!;
  await launch.onclick!();
  expect(order).toBe('first order');
  const second = launch.onclick!();
  const during = order;
  expect(launch.disabled).toBe(true);
  pending.resolve();
  await second;
  expect(launch.disabled).toBe(false);
  expect(runs).toEqual(['retry', 'retry']);
  expect([during, order]).toEqual([undefined, undefined]);
  const text = nodes.map(node => node.textContent);
  expect(text).toContain(outcome === 'interrupted'
    ? 'Practice interrupted. No result was verified.' : 'Response unknown');
  dispose();
});

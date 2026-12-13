import { expect, it, vi } from 'vitest';
import { createFixturePlatform, fixtureContext, validCheckout } from '../helpers.js';

it('forwards the explicit zero wait without losing or repeating the reservation', async () => {
  const reserve = vi.fn(async () => ({ acknowledgement: 'held' as const, output: {} }));
  let reject!: (reason: Error) => void;
  const pending = new Promise<void>((_, fail) => { reject = fail; });
  const record = vi.fn(() => pending);
  const onTraceError = vi.fn();
  const shop = createFixturePlatform({
    providers: { checkout: { reserve } }, traceRecorder: { record }, traceRecorderTimeoutMs: 0, onTraceError,
  });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    const result = await shop.executeAction(fixtureContext, 'create-order', validCheckout);
    expect(result.status).toBe('success');
    expect(onTraceError).toHaveBeenCalledWith(expect.objectContaining({ message: 'Trace recording is still pending' }));
    reject(new Error('late recorder rejection'));
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(onTraceError).toHaveBeenCalledOnce();
    expect(record).toHaveBeenCalledOnce();
    expect(reserve).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
}, 1500);

it('rejects unsupported recorder deadlines when the platform is created', () => {
  expect(() => createFixturePlatform({ traceRecorderTimeoutMs: 2001 })).toThrow(/traceRecorderTimeoutMs/);
});

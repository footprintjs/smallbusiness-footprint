/** Portable projection of a host-admitted, saved decision. No runtime, tool or provider execution. */
export type CommerceWhySelection = Readonly<{ subject: string; run: string }>;
type Steps = readonly [source: string, check: string, result: string];
type Recovery = 'succeeded' | 'failed' | 'unknown';
export type CommerceWhy = { readonly status: 'unknown' } | {
  readonly status: 'explained';
  /** Read right-to-left for Why. A later outcome is independent of these steps. */
  readonly steps: Steps;
  readonly recovery?: Recovery;
};

const shipping = {
  'no-rates': ['Shipping quote', 'No rates returned', 'No delivery option'],
  'carriers-disabled': ['Quoted carriers', 'None enabled for this order', 'No delivery option'],
  'selection-unavailable': ['Saved delivery choice', 'No matching option', 'Choice unavailable'],
} as const;
const payment = {
  'details-mismatch': ['Payment details', 'Details didn’t match', 'Confirmation blocked'],
  'provider-unconfirmed': ['Payment provider', 'Result unconfirmed', 'Check needed'],
  'provider-failed': ['Payment provider', 'Failure reported', 'Attempt failed'],
  'needs-review': ['Payment record', 'Review requested', 'Owner check needed'],
  'pending-check': ['Payment record', 'Result pending', 'Check needed'],
  expired: ['Checkout record', 'Expiry recorded', 'Checkout expired'],
} as const;

const limits = {
  gte: ['at least', (a: number, b: number) => a >= b],
  gt: ['more than', (a: number, b: number) => a > b],
  lte: ['at most', (a: number, b: number) => a <= b],
  lt: ['less than', (a: number, b: number) => a < b],
  eq: ['exactly', (a: number, b: number) => a === b],
} as const;
type Operator = keyof typeof limits;
type Fact =
  | { kind: 'shipping'; reason: keyof typeof shipping }
  | { kind: 'payment'; reason: keyof typeof payment }
  | { kind: 'gateway'; reason: 'timeout'; service: 'payment' | 'order-storage'; retry: Recovery }
  | { kind: 'rule'; operator: Operator; actual: number; required: number; passed: false }
  | { kind: 'stock'; available: number; required: number; shortfall: true }
  | { kind: 'unavailable'; reason: 'off-sale' }
  | { kind: 'timeout'; ms: number; reason: 'headers' }
  | { kind: 'database'; reason: 'duplicate-receipt' }
  | { kind: 'bank'; reason: 'authorization-failed'; later: 'unknown' | 'captured' };
export type CommerceWhyRecord = CommerceWhySelection & Fact;

const unknown = Object.freeze({ status: 'unknown' } as const);
function result(steps: Steps, recovery?: Recovery): CommerceWhy {
  return Object.freeze({ status: 'explained', steps: Object.freeze(steps), ...(recovery ? { recovery } : {}) });
}

// Read data descriptors once. Never interpolate private text, keys or unexplained identifiers.
type Fields = Record<string, unknown>;
function fields(input: unknown): Fields | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return;
  const proto = Object.getPrototypeOf(input);
  if (proto !== null && proto !== Object.prototype) return;
  const keys = Reflect.ownKeys(input);
  if (keys.length > 7) return;
  const data = Object.create(null) as Fields;
  for (const key of keys) {
    if (typeof key !== 'string') return;
    const desc = Object.getOwnPropertyDescriptor(input, key);
    if (!desc?.enumerable || !('value' in desc)) return;
    data[key] = desc.value;
  }
  return data;
}
const id = (s: unknown) => typeof s === 'string' && s.length <= 256 && /^[a-zA-Z0-9._:-]+$/.test(s);
const natural = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const lookup = <T extends object>(table: T, key: unknown): T[keyof T] | undefined =>
  typeof key === 'string' && Object.hasOwn(table, key) ? table[key as keyof T] : undefined;

function show(e: Fields): CommerceWhy {
  const size = Object.keys(e).length;
  switch (e.kind) {
    case 'shipping':
    case 'payment': {
      const steps = e.kind === 'shipping' ? lookup(shipping, e.reason) : lookup(payment, e.reason);
      return size === 4 && steps ? result(steps) : unknown;
    }
    case 'gateway':
      if (size === 6 && e.reason === 'timeout' && (e.service === 'payment' || e.service === 'order-storage') &&
          (e.retry === 'succeeded' || e.retry === 'failed' || e.retry === 'unknown'))
        return result([e.service === 'payment' ? 'Payment service' : 'Order storage',
          'Wait limit reached', 'Timeout reported'], e.retry);
      break;
    case 'rule': {
      // Check consistency with a recorded false result. Never infer execution from two numbers.
      const check = lookup(limits, e.operator);
      if (size === 7 && check && e.passed === false && natural(e.actual) && natural(e.required)
          && !check[1](e.actual, e.required))
        return result(['Observed ' + e.actual, 'Needed ' + check[0] + ' ' + e.required, 'Rule not met']);
      break;
    }
    case 'stock':
      if (size === 6 && e.shortfall === true && natural(e.available) && natural(e.required) && e.available < e.required)
        return result([e.available + ' available', e.required + ' needed', 'Confirmation blocked']);
      break;
    case 'unavailable':
      if (size === 4 && e.reason === 'off-sale')
        return result(['Item marked unavailable', 'Stock check stopped', 'Confirmation blocked']);
      break;
    case 'timeout':
      if (size === 5 && e.reason === 'headers' && natural(e.ms) && e.ms > 0 && e.ms <= 86400000)
        return result([e.ms + ' ms', 'No reply in time', 'Timed out']);
      break;
    case 'database':
      if (size === 4 && e.reason === 'duplicate-receipt')
        return result(['ID already used', 'Save refused', 'This attempt blocked']);
      break;
    case 'bank':
      if (size === 5 && e.reason === 'authorization-failed' && (e.later === 'unknown' || e.later === 'captured'))
        return result(['Approval failed', 'Failed', 'Unconfirmed'], e.later === 'captured' ? 'succeeded' : 'unknown');
      break;
  }
  return unknown;
}

/**
 * Present a single saved finding. Pass a separately authorized selection and a CommerceWhyRecord
 * from a trusted adapter. Equality checks prevent accidental mixing. They do not authenticate input.
 * To inspect a native record first, use readCommerceCheck. Do not pass live objects or proxies.
 */
export function readCommerceWhy(selection: CommerceWhySelection, record: unknown): CommerceWhy {
  try {
    const s = fields(selection), e = fields(record);
    if (!s || Object.keys(s).length !== 2 || !id(s.subject) || !id(s.run) ||
        !e || s.subject !== e.subject || s.run !== e.run) return unknown;
    return show(e);
  } catch { return unknown; }
}

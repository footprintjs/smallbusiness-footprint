/** Offline shop practice. Never register a live order, provider or database here. */
import { createSimulator, type Simulator } from 'footprint-blueprint/testing/simulator';

const labels = {
  'http-400': '400 · Invalid request', 'http-401': '401 · Sign in required',
  'http-403': '403 · Access refused', 'http-404': '404 · Not found',
  'http-409': '409 · Conflicting update', 'http-422': '422 · Invalid details',
  'http-429': '429 · Too many requests', 'http-500': '500 · Service error',
  'http-502': '502 · Invalid service reply', 'http-503': '503 · Service unavailable',
  'http-504': '504 · Timed out', timeout: 'Time limit reached',
  connection: 'Connection interrupted', 'retry-success': 'Retry succeeds',
  'retry-failed': 'Retry fails', missing: 'Missing evidence', accepted: 'Request accepted',
  declined: 'Payment declined', stock: 'Out of stock', unavailable: 'Unavailable',
  'save-failed': 'Save failed', other: 'Shop rule',
} as const;
type Key = keyof typeof labels;
export type Connection = 'store' | 'provider' | 'infrastructure' | 'business';
export type CommerceFault = { readonly code: Key; readonly status?: number };
export interface CommerceOperation<T> {
  readonly category: Connection;
  readonly service: string;
  readonly api: string;
  readonly cases: readonly {
    readonly id: string;
    readonly fault: Key;
    readonly label?: string;
    readonly run: (fault: CommerceFault) => T | Promise<T>;
  }[];
}
const faults = Object.fromEntries((Object.keys(labels) as Key[]).map(code => [
  code, code.startsWith('http-') ? { code, status: Number(code.slice(5)) } : { code },
])) as Record<Key, CommerceFault>;

/** Only the trusted server supplies callbacks. A browser gets labels and submits one ID. */
export function createCommerceSimulator<T = unknown>(operations: readonly CommerceOperation<T>[]): Simulator<T> {
  return createSimulator<Record<Key, CommerceFault>, T>(faults, operations.map(operation => {
    if (!['store', 'provider', 'infrastructure', 'business'].includes(operation.category)) {
      throw new TypeError('Unknown shop connection');
    }
    return {
      ...operation,
      cases: operation.cases.map(item => {
        if (!Object.hasOwn(labels, item.fault)) throw new TypeError('Unknown shop fault');
        return { ...item, label: item.label ?? labels[item.fault] };
      }),
    };
  }));
}

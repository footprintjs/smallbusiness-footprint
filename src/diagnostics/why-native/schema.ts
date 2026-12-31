export type CommerceCheck =
  | { readonly kind: 'signal'; readonly binding: string; readonly signal: string; readonly finding: string }
  | { readonly kind: 'message' | 'stock'; readonly binding: string; readonly supplied: number; readonly expected: number };

export interface CommerceCheckPath {
  readonly impact: boolean;
  readonly links: readonly string[];
  /** A local check cannot establish that all events in the larger workflow were captured. */
  readonly complete: false;
}

type Fields = Record<string, unknown>;
function fields(value: unknown): value is Fields {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

const token = (x: unknown): x is string =>
  typeof x === 'string' && /^[A-Za-z0-9_.:-]{1,96}$/.test(x) && x !== 'unknown' && x !== 'unclassified';
const count = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0;

/** Read own data once. The caller supplies this policy separately from the archived run. */
export function admission(value: unknown): CommerceCheck | undefined {
  if (!fields(value) || Reflect.ownKeys(value).length !== 4) return;
  const get = (key: string): unknown => Object.getOwnPropertyDescriptor(value, key)?.value;
  const kind = get('kind'), binding = get('binding');
  if (typeof binding !== 'string' || !token(binding)) return;
  if (kind === 'signal') {
    const signal = get('signal'), finding = get('finding');
    if (/^[0-9a-f]{64}$/.test(binding) && token(signal) && token(finding)) return { kind, binding, signal, finding };
    return;
  }
  if (kind !== 'message' && kind !== 'stock') return;
  const supplied = get('supplied'), expected = get('expected');
  if (!count(supplied) || !count(expected) || supplied >= expected || (kind === 'message' && expected > 99)) return;
  return { kind, binding, supplied, expected };
}

export const stages = {
  signal: ['observe', 'rule', 'matched'],
  stock: ['inventory', 'demand', 'compare', 'check', 'short'],
  message: ['message', 'template', 'compare', 'check', 'short'],
} as const;

/** Require the original writes and the same final cut for this one root run. */
export function checkRun(saved: unknown, input: CommerceCheck): string | undefined {
  if (!fields(saved)) return;
  const { commitLog: log, sharedState: state, logAddress: address, runId } = saved;
  const ids = stages[input.kind];
  if (!fields(state) || !fields(address) || typeof runId !== 'string' || !runId ||
      address.logRunId !== runId || !Array.isArray(address.drillPath) || address.drillPath.length !== 0 ||
      !Array.isArray(log) || log.length !== ids.length ||
      !ids.every((id, i) => fields(log[i]) && log[i].stageId === id && log[i].idx === i &&
        log[i].runtimeStageId === id + '#' + i)) return;
  const agrees = (i: number, key: string, value: unknown) =>
    state[key] === value && log.every((visit, j) => {
      if (!fields(visit.overwrite) || !Array.isArray(visit.trace)) return false;
      // An identical final value cannot certify an intervening change of identity.
      const writes = visit.trace.filter((t: unknown) => fields(t) && t.path === key);
      return i === j ? visit.overwrite[key] === value && writes.length === 1 && writes[0].verb === 'set'
        : !Object.hasOwn(visit.overwrite, key) && writes.length === 0;
    });
  if (input.kind === 'signal') {
    if (agrees(0, 'binding', input.binding) && agrees(0, 'signal', input.signal) &&
        agrees(2, 'finding', input.finding)) return runId;
    return;
  }
  if (agrees(0, 'request', input.binding) && agrees(0, 'supplied', input.supplied) &&
      agrees(1, 'expected', input.expected) && agrees(2, 'shortfall', true) &&
      agrees(4, 'finding', input.kind === 'stock' ? 'insufficient-stock' : 'missing-detail')) return runId;
}

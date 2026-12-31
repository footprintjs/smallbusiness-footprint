import { describe, expect, it } from 'vitest';
import { decide, derive, flowChart, FlowChartExecutor, ref } from 'footprintjs';
import { controlDepRecorder } from 'footprintjs/trace';
import { readCommerceCheck } from '../index.js';

const binding = 'ab'.repeat(32);
const options = {
  readTracking: 'full', writeProvenance: 'reads-prefix', readSources: true,
  captureCoverage: true, commitValues: 'delta',
} as const;
const signal = { kind: 'signal', binding, signal: 'service:late', finding: 'timeout' } as const;

async function notice(observed = signal.signal as string, record = true) {
  const chart = flowChart<{ binding: string; signal: string; finding: string }>('Notice', s => {
    s.binding = binding;
    s.signal = observed;
  }, 'observe')
    .addDeciderFunction('Is the result recorded?', s =>
      decide(s, [{ when: { signal: { eq: signal.signal } }, then: 'matched' }], 'unknown'), 'rule')
    .addFunctionBranch('matched', 'Known', s => { s.finding = signal.finding; })
    .addFunctionBranch('unknown', 'Unknown', s => { s.finding = 'unknown'; })
    .setDefault('unknown').end().build();
  const run = new FlowChartExecutor(chart, options);
  if (record) run.attachCombinedRecorder(controlDepRecorder());
  await run.run();
  return JSON.stringify(run.getSnapshot());
}

interface Inputs {
  request: string;
  supplied: number;
  expected: number;
  shortfall: boolean | null;
  finding: string;
}
function pair(kind: 'message' | 'stock') {
  return { kind, binding: kind === 'stock' ? binding : '12345678-1234-4567-8000-000000000001', supplied: 2, expected: 3 };
}

async function shortage(kind: 'message' | 'stock', mode: 'derive' | 'plain' | 'missing' | 'restore' = 'derive') {
  const input = pair(kind);
  const chart = flowChart<Inputs>('Available', s => {
    s.request = input.binding;
    s.supplied = input.supplied;
  }, kind === 'message' ? 'message' : 'inventory')
    .addFunction('Required', s => {
      if (mode === 'restore') s.request = 'different';
      if (mode !== 'missing') s.expected = input.expected;
    },
      kind === 'message' ? 'template' : 'demand')
    .addFunction('Check quantity', s => {
      if (mode === 'plain') s.shortfall = s.supplied < s.expected;
      else derive(s, 'shortfall', { supplied: { lt: ref('expected') } });
    }, 'compare')
    .addDeciderFunction('Refuse?', s =>
      decide(s, [{ when: { shortfall: { eq: true } }, then: 'short' }], 'unclear'), 'check')
    .addFunctionBranch('short', 'Insufficient', s => {
      if (mode === 'restore') s.request = input.binding;
      s.finding = kind === 'message' ? 'missing-detail' : 'insufficient-stock';
    })
    .addFunctionBranch('unclear', 'Unknown', s => { s.finding = 'unknown'; })
    .setDefault('unclear').end().build();
  const run = new FlowChartExecutor(chart, options);
  run.attachCombinedRecorder(controlDepRecorder());
  await run.run();
  return JSON.stringify(run.getSnapshot());
}

describe('saved commerce checks', () => {
  it('walks the native equality rule in both directions without returning its values', async () => {
    const bytes = await notice();
    expect(await readCommerceCheck(bytes, signal)).toEqual({
      links: ['control', 'compared'], impact: true, complete: false,
    });
    for (const changed of [
      { binding: 'ff'.repeat(32) }, { signal: 'other' }, { finding: 'another' },
    ]) expect(await readCommerceCheck(bytes, { ...signal, ...changed })).toBeUndefined();
  });

  it('withholds a plain or crossed record, an extra rule and a damaged visit', async () => {
    expect(await readCommerceCheck(await notice('other'), signal)).toBeUndefined();
    expect(await readCommerceCheck(await notice(signal.signal, false), signal)).toBeUndefined();
    const bytes = await notice();
    const altered = JSON.parse(bytes);
    altered.commitLog[1].runtimeStageId = 'rule#9';
    expect(await readCommerceCheck(JSON.stringify(altered), signal)).toBeUndefined();
    const extra = JSON.parse(bytes);
    const rules = extra.recorders[0].data.decisions[0].evidence.rules;
    rules.push({ ...rules[0], ruleIndex: 1 });
    expect(await readCommerceCheck(JSON.stringify(extra), signal)).toBeUndefined();
    for (const broken of ['{', 'null', '[]', ' '.repeat(16384) + bytes]) {
      expect(await readCommerceCheck(broken, signal)).toBeUndefined();
    }
  });

  for (const kind of ['stock', 'message'] as const) {
    it('binds both ' + kind + ' inputs and checks the saved derived decision and impact', async () => {
      const bytes = await shortage(kind);
      const expected = pair(kind);
      expect(await readCommerceCheck(bytes, expected)).toEqual({
        links: ['control', 'compared', 'derived', 'compared', 'compared'], impact: true, complete: false,
      });
      for (const changed of [
        { binding: 'aa'.repeat(32) }, { supplied: 0 }, { expected: 4 }, { supplied: 3 },
        { kind: kind === 'message' ? 'stock' as const : 'message' as const },
      ]) expect(await readCommerceCheck(bytes, { ...expected, ...changed })).toBeUndefined();
    });

    it('rejects absent or edited ' + kind + ' operands even if the label survives', async () => {
      const bytes = await shortage(kind);
      const expected = pair(kind);
      for (const missing of ['recorders', 'readSources']) {
        const changed = JSON.parse(bytes);
        delete changed[missing];
        expect(await readCommerceCheck(JSON.stringify(changed), expected)).toBeUndefined();
      }
      const edited = JSON.parse(bytes);
      edited.commitLog[2].trace[0].derivation.op = 'gt';
      expect(await readCommerceCheck(JSON.stringify(edited), expected)).toBeUndefined();
      const crossed = JSON.parse(bytes);
      crossed.commitLog[0].overwrite.request = 'crossed';
      expect(await readCommerceCheck(JSON.stringify(crossed), expected)).toBeUndefined();
      for (const mode of ['plain', 'missing', 'restore'] as const) {
        expect(await readCommerceCheck(await shortage(kind, mode), expected)).toBeUndefined();
      }
    });
  }

  it('does not read a getter on the requested scope', async () => {
    let reads = 0;
    const input = { ...signal, get binding() { reads++; return binding; } };
    expect(await readCommerceCheck(await notice(), input)).toBeUndefined();
    expect(reads).toBe(0);
  });
});

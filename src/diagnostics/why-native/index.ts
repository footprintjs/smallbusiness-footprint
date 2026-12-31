import {
  classifyEdge, createRecordGraph, explain, recordScopesFromSnapshot,
  type NodeId, type TraversedEdge,
} from 'foottrace/cause';
import { admission, checkRun, stages, type CommerceCheck, type CommerceCheckPath } from './schema.js';

export type { CommerceCheck, CommerceCheckPath } from './schema.js';

function matches(edge: TraversedEdge, key: string, op: 'eq' | 'lt', actual: string, threshold: unknown, side?: 'left' | 'right') {
  const condition = edge.comparisons?.[0];
  return edge.comparisons?.length === 1 && condition?.key === key && condition.operand === side &&
    condition.ruleIndex === 0 && condition.conditionIndex === 0 && condition.op === op &&
    condition.threshold === threshold && condition.actualSummary === actual && condition.result === true &&
    condition.redacted === false && !condition.thresholdRedacted && !condition.thresholdSummarized;
}

type Node = (index: number, key?: string) => NodeId;

/** Follow the recorded edges to their exact source visits. Reading both counts alone is insufficient. */
function origins(edges: readonly TraversedEdge[], node: Node, input: CommerceCheck) {
  const [branch, rule, derivation, left, right] = edges;
  const classes = edges.map(classifyEdge).join();
  if (input.kind === 'signal') {
    if (classes !== 'control,compared' || branch.from !== node(2, 'finding') || branch.to !== node(1) ||
        rule.from !== node(1) || rule.to !== node(0, 'signal') ||
        !matches(rule, 'signal', 'eq', JSON.stringify(input.signal), input.signal)) return;
    return { inputs: [rule.to], affected: [node(1), node(2)] };
  }
  const shortfall = node(2, 'shortfall'), supplied = node(0, 'supplied'), expected = node(1, 'expected');
  if (classes !== 'control,compared,derived,compared,compared' ||
      branch.from !== node(4, 'finding') || branch.to !== node(3) ||
      rule.from !== node(3) || rule.to !== shortfall || !matches(rule, 'shortfall', 'eq', 'true', true) ||
      derivation.from !== shortfall || left.from !== derivation.to || right.from !== derivation.to ||
      left.to !== supplied || right.to !== expected ||
      !matches(left, 'supplied', 'lt', String(input.supplied), input.expected, 'left') ||
      !matches(right, 'expected', 'lt', String(input.supplied), input.expected, 'right')) return;
  return { inputs: [supplied, expected], affected: [shortfall, node(3), node(4)] };
}

/**
 * Read a single native commerce check from a host-authorized JSON snapshot.
 * The caller owns source integrity, the matching request and the public rule policy.
 * Unsupported history returns undefined. No raw values or order keys are returned.
 */
export async function readCommerceCheck(bytes: string, expected: CommerceCheck): Promise<CommerceCheckPath | undefined> {
  try {
    if (typeof bytes !== 'string' || bytes.length > 16_384) return;
    const input = admission(expected);
    if (!input) return;
    const saved: unknown = JSON.parse(bytes);
    const runId = checkRun(saved, input);
    if (!runId) return;
    const { scopes, gaps, decisionMatch: match } = recordScopesFromSnapshot(saved, input.kind === 'signal' ? {} : {
      decisionPolicy: { logRunId: runId, runtimeStageId: 'check#3', key: 'shortfall', trueRuleIndex: 0 },
    });
    const [scope] = scopes;
    if (gaps.length || scopes.length !== 1 || !scope.complete) return;
    if (input.kind === 'signal') {
      // Only a Boolean comparison can use the built-in trueRuleIndex policy.
      const evidence = scope.decisionEvidence?.['rule#1'];
      const first = evidence?.rules[0];
      if (!evidence || !('chosen' in evidence) || evidence.chosen !== 'matched' ||
          evidence.default !== 'unknown' || evidence.rules.length !== 1 || first?.type !== 'filter' ||
          first.matched !== true || first.ruleIndex !== 0 || first.branch !== 'matched' ||
          first.matchError !== undefined || first.conditions.length !== 1) return;
    } else if (match?.status !== 'matched' || match.sourceCommitIdx !== 2 || match.deciderCommitIdx !== 3 ||
        match.entryCommitIdx !== 4 || match.sourceId !== 'compare#2' || match.entryId !== 'short#4' ||
        match.ruleIndex !== 0) return;

    const graph = createRecordGraph(scopes, { includeComparisonValues: true });
    const ids = stages[input.kind];
    const node: Node = (i, key) => graph.nodeId(scope.address, {
      commitIdx: i, runtimeStageId: ids[i] + '#' + i, key,
    });
    const { backward } = await explain(graph, node(ids.length - 1, 'finding'), { includeBackward: true });
    if (!backward) return;
    const path = origins(backward.edges, node, input);
    if (!path) return;
    let impact = true;
    for (const source of path.inputs) {
      const result = await explain(graph, source);
      if (!path.affected.every(step => result.impact.nodes.includes(step))) impact = false;
    }
    return { impact, links: backward.edges.map(classifyEdge), complete: false };
  } catch {
    return undefined;
  }
}

/**
 * Exercise the public ESM entry points using synthetic orders. A real shop
 * authenticates its owner and commits the command and receipt atomically.
 */
import assert from 'node:assert/strict';
import { FlowChartExecutor } from 'footprintjs';
import { ownerRunbookChart } from 'smallbusiness-footprint/runbooks';

const book = { id: 'order-review', version: '1', actions: { pending: 'prepare-draft' } };

async function check(finding, decision, expected) {
  const target = { tenant: 'shop-a', incident: 'review-1', subject: 'order-1' };
  let reads = 0;
  const receipts = new Map();
  function runner() {
    const chart = ownerRunbookChart(book, target, {
      async inspect() {
        reads++;
        return finding;
      },
      async applyOnce(command) {
        const previous = receipts.get(command.operationKey);
        if (previous) {
          assert.deepEqual(command, previous);
          return 'already-applied';
        }
        assert.equal(command.subject, target.subject);
        assert.equal(command.action, book.actions.pending);
        assert.equal(command.finding, 'pending');
        receipts.set(command.operationKey, command);
        return 'applied';
      },
    });
    return new FlowChartExecutor(chart);
  }

  let run = runner();
  await run.run();
  assert.equal(receipts.size, 0);
  assert.equal(run.isPaused(), finding === 'pending');
  if (run.isPaused()) {
    const saved = JSON.stringify(run.getCheckpoint());
    const answer = { decision, incident: target.incident, action: book.actions.pending };
    run = runner();
    await run.resume(JSON.parse(saved), answer);
    if (expected === 'applied') {
      const replay = runner();
      await replay.resume(JSON.parse(saved), answer);
      assert.equal(replay.getSnapshot().sharedState.outcome, 'already-applied');
    }
  }
  assert.equal(run.getSnapshot().sharedState.outcome, expected);
  assert.equal(reads, 1);
  assert.equal(receipts.size, expected === 'applied' ? 1 : 0);
  console.log(expected, receipts.size, 'drafts');
}

await check('pending', 'approve', 'applied');
await check('pending', 'decline', 'declined');
await check(null, undefined, 'unresolved');

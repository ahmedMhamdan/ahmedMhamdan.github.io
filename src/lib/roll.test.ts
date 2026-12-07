// Unit tests for the rolling billboard's timing. Run: npm test.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ROLL, ROLL_TURN, rollAt } from './roll.ts';

describe('rollAt', () => {
  const rows = 30;
  it('starts above the stage and comes down into place', () => {
    assert.deepEqual(rollAt(0, rows), { off: -rows, entering: true });
    const mid = rollAt(ROLL.in / 2, rows)!;
    assert.ok(mid.off < 0 && mid.off > -rows && mid.entering);
    assert.deepEqual(rollAt(ROLL.in + 0.001, rows), { off: 0, entering: false });
  });
  it('only ever moves down within a turn', () => {
    let last = -Infinity;
    for (let t = 0; t < ROLL.in + ROLL.hold + ROLL.out; t += 0.01) {
      const r = rollAt(t, rows)!;
      assert.ok(r.off >= last, `moved up at ${t.toFixed(2)} s`);
      last = r.off;
    }
  });
  it('holds in place, then leaves below the stage', () => {
    assert.equal(rollAt(ROLL.in + ROLL.hold / 2, rows)!.off, 0);
    const out = rollAt(ROLL.in + ROLL.hold + ROLL.out - 0.001, rows)!;
    assert.ok(out.off >= rows - 1);
  });
  it('is dark between turns, then comes round again', () => {
    assert.equal(rollAt(ROLL_TURN - ROLL.gap / 2, rows), null);
    assert.deepEqual(rollAt(ROLL_TURN, rows), rollAt(0, rows));
    assert.deepEqual(rollAt(3 * ROLL_TURN + 1, rows), rollAt(1, rows));
  });
});

// Unit tests for the dial scale geometry. Run: npm test.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { END, HI, LINES, LO, lineOf, rowOf } from './dial.ts';
import { H, W, endArrow, freqAtPoint, markAt, needleX } from './scale.ts';

const close = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);
const lineMid = (line: number) => 6 + (line + 0.5) * ((H - 12) / LINES.length);

describe('scale', () => {
  it('finds the frequency under the needle of any frequency', () => {
    for (const f of [88, 88.7, 91.99, 92, 93.8, 94, 95.4, 96.8, 103.3, 107.5]) {
      const hit = freqAtPoint(needleX(f), lineMid(lineOf(f)));
      assert.equal(hit.row, rowOf(f));
      assert.equal(hit.line, lineOf(f));
      close(hit.freq, f, 1e-2);
    }
  });
  it('finds a station at its mark', () => {
    for (const [f, line] of [[92.2, 1], [94.6, 2], [98, 3]]) {
      const m = markAt(f);
      const hit = freqAtPoint(m.x + 2.5, m.y + 3);
      assert.equal(hit.line, line);
      close(hit.freq, f, 1e-2);
    }
  });
  it('spreads WORK over two lines, so its stations stand twice as far apart', () => {
    assert.ok(markAt(93.0).x - markAt(92.2).x > 2 * (markAt(90).x - markAt(89.2).x) - 0.05);
    assert.equal(markAt(92.2).x, markAt(94.2).x, 'the second line starts again at the left');
  });
  it('puts the end arrow past the last row, where a press reads as the end of the dial', () => {
    const [x, y] = endArrow().slice(1).split(/[ L]/).map(Number);
    assert.ok(x > needleX(END) && x + 7 < W, 'beside the needle at the end, inside the window');
    assert.deepEqual(freqAtPoint(x + 2.5, y + 3), { row: 4, line: 5, freq: END });
  });
  it('clamps points outside the scale to the nearest row and track end', () => {
    assert.deepEqual(freqAtPoint(-50, -50), { row: 0, line: 0, freq: LO });
    assert.deepEqual(freqAtPoint(W + 50, H + 50), { row: 4, line: 5, freq: HI });
    // Over the band keys: the start of that line.
    assert.equal(freqAtPoint(20, lineMid(2)).freq, 94);
    assert.equal(freqAtPoint(20, lineMid(3)).freq, 96);
  });
});

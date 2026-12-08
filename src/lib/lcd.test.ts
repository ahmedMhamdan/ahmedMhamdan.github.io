import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LCD } from './dial.ts';
import { blankRow, nameRow, putDots, rowPath, volumeRow } from './lcd.ts';

const dots = (rows: string[]) => ({ w: rows[0].length, h: rows.length, m: Uint8Array.from(rows.join(''), (c) => +c) });
const lit = (row: Uint8Array) => [...row.keys()].filter((i) => row[i]).map((i) => [i % LCD.cols, Math.floor(i / LCD.cols)]);

test('words stand against the right edge', () => {
  assert.deepEqual(lit(putDots(blankRow(), dots(['10', '01']), LCD.cols)), [[LCD.cols - 2, 0], [LCD.cols - 1, 1]]);
});

test('what falls outside the row is cut', () => {
  assert.deepEqual(lit(putDots(blankRow(), dots(['11']), 1, LCD.rows - 1)), [[0, LCD.rows - 1]]);
  assert.deepEqual(lit(putDots(blankRow(), dots(['1']), 1, -1)), []);
});

test('one square per lit dot, inset to the dot size', () => {
  const row = putDots(blankRow(), dots(['1']), 3, 2);
  assert.equal(rowPath(row), 'M2.11 2.11h0.78v0.78h-0.78z');
  assert.equal(rowPath(blankRow()), '');
});

test('locked, the name stands whole; with no name the row is dark', () => {
  const name = dots(['111', '101']);
  assert.deepEqual(nameRow(name, 0.3, true, Math.random), putDots(blankRow(), name, LCD.cols));
  assert.equal(nameRow(null, 1, false, Math.random).some(Boolean), false);
});

test('searching, dots come through with the strength, and stray ones only where the name stands', () => {
  const name = dots(['1111', '0000']);
  // rnd 0: every dot of the name kept, and a stray dot wherever one may be (strong enough signal).
  const all = lit(nameRow(name, 0.5, false, () => 0));
  assert.ok(all.every(([x]) => x >= LCD.cols - 4));
  assert.ok(all.length > 4);
  // rnd near 1: nothing comes through.
  assert.equal(nameRow(name, 0.5, false, () => 0.999).some(Boolean), false);
  // A weak signal keeps some dots and adds no stray ones.
  assert.ok(lit(nameRow(name, 0.1, false, () => 0)).every(([, y]) => y === 0));
});

test('the volume: the number stands on the baseline, left of the word', () => {
  const row = volumeRow(dots(['11', '11']), dots(['1', '1']), 5);
  const gap = Math.max(2, Math.round(LCD.rows * 0.3));
  assert.deepEqual(lit(row).filter(([x]) => x < LCD.cols - 2), [[LCD.cols - 2 - gap - 1, 4], [LCD.cols - 2 - gap - 1, 5]]);
});

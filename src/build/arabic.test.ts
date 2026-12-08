import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arabicDots, placeMarks } from './arabic.ts';

const lit = (grid: Uint8Array, cols: number) =>
  [...grid].flatMap((v, i) => (v ? [`${i % cols},${Math.floor(i / cols)}`] : []));

test('two nuqtas closer than one LED stand apart, a dark LED between them', () => {
  const grid = new Uint8Array(10 * 6);
  placeMarks(grid, 10, 6, [{ x: 4.6, y: 1.5 }, { x: 5.4, y: 1.5 }], 1);
  assert.deepEqual(lit(grid, 10), ['4,1', '6,1']);
});

test("a nuqta over two (ث) moves up, clear of them", () => {
  const grid = new Uint8Array(10 * 6);
  placeMarks(grid, 10, 6, [{ x: 5, y: 1.4 }, { x: 4.2, y: 2.6 }, { x: 5.8, y: 2.6 }], 1);
  assert.deepEqual(lit(grid, 10), ['5,0', '4,2', '6,2']);
});

test("a letter's nuqtas move away from it together", () => {
  // A stroke along row 3: the two nuqtas, set on row 2, would touch it, so both go up to row 1.
  const grid = new Uint8Array(10 * 8);
  for (let x = 0; x < 10; x++) grid[3 * 10 + x] = 1;
  placeMarks(grid, 10, 8, [{ x: 3.5, y: 2.5 }, { x: 5.5, y: 2.5 }], 1);
  assert.deepEqual(lit(grid, 10).filter((p) => !p.endsWith(',3')), ['3,1', '5,1']);
});

test('in قصتي the nuqtas over ق and ت and under ي are single LEDs, none touching another', async () => {
  const d = await arabicDots('قصتي', 14);
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < d.w && y < d.h && d.m[y * d.w + x] === 1;
  // Above the letters (the first four rows) and below them (the last two), every lit LED stands alone.
  const marks: string[] = [];
  for (const y of [0, 1, 2, 3, d.h - 2, d.h - 1])
    for (let x = 0; x < d.w; x++)
      if (on(x, y)) {
        marks.push(`${x},${y}`);
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]])
          assert.ok(!on(x + dx, y + dy), `the LED at ${x},${y} touches another`);
      }
  assert.equal(marks.length, 6);
});

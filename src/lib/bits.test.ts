import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pack, rowsOf, unpack } from './bits.ts';

const dots = (rows: string[]) => ({ w: rows[0].length, h: rows.length, m: Uint8Array.from(rows.join(''), (c) => +c) });

test('packs eight dots to a byte, first dot highest, in base64', () => {
  assert.deepEqual(pack(dots(['10000000'])), { w: 8, h: 1, b: 'gA==' });
  assert.deepEqual(pack(dots(['11111111', '00000001'])), { w: 8, h: 2, b: '/wE=' });
});

test('unpacks what it packed, whatever the size', () => {
  for (const [w, h] of [[1, 1], [3, 5], [7, 9], [54, 14], [97, 21]]) {
    const m = Uint8Array.from({ length: w * h }, (_, i) => ((i * 7919) % 5 < 2 ? 1 : 0));
    const back = unpack(pack({ w, h, m }));
    assert.equal(back.w, w);
    assert.equal(back.h, h);
    assert.deepEqual(Array.from(back.m), Array.from(m));
  }
});

test('rows read top to bottom, left to right', () => {
  assert.deepEqual(rowsOf(unpack(pack(dots(['101', '010'])))), ['101', '010']);
});

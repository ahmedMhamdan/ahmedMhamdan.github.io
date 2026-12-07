// Unit tests for the hidden station's Morse timeline. Run: npm test.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MORSE, morseAt, morseCode, stillUnits, timeline } from './morse.ts';

describe('timeline', () => {
  it('times a dot as one unit and a dash as three, one unit apart', () => {
    const t = timeline('A'); // .-
    assert.deepEqual(t.marks, [
      { at: 0, len: 1, char: 0 },
      { at: 2, len: 3, char: 0 },
    ]);
    assert.equal(t.message, 5);
    assert.equal(t.length, 5 + MORSE.tailUnits);
  });

  it('leaves three units between letters and seven between words', () => {
    const t = timeline('E E'); // . (7) .
    assert.deepEqual(
      t.marks.map((m) => m.at),
      [0, 8],
    );
    const u = timeline('EE');
    assert.deepEqual(
      u.marks.map((m) => m.at),
      [0, 4],
    );
  });

  it('spans each character, with null for a space', () => {
    const t = timeline('YOU FOUND ME');
    assert.equal(t.spans.length, 12);
    assert.equal(t.spans[3], null);
    assert.deepEqual(t.spans[0], { at: 0, end: 13, code: '-.--' });
    // U ends at 13 + 3 + 11 + 3 + 7 = 37; the word gap puts F at 44.
    assert.equal(t.spans[2]!.end, 37);
    assert.equal(t.spans[4]!.at, 44);
    assert.equal(t.message, 113);
  });

  it('knows letters and digits in either case, and nothing else', () => {
    assert.equal(morseCode('y'), '-.--');
    assert.equal(morseCode('0'), '-----');
    assert.equal(morseCode(' '), undefined);
    assert.equal(morseCode('?'), undefined);
  });
});

describe('morseAt', () => {
  const t = timeline('YOU FOUND ME');

  it('keys the first mark at the lock, with nothing decoded yet', () => {
    assert.deepEqual(morseAt(t, 0), { pass: 0, u: 0, key: true, mark: 0, char: 0, decoded: 0 });
  });

  it('lifts the key between marks', () => {
    const now = morseAt(t, 3.5); // Y: dash 0–3, gap, dot 4–5
    assert.equal(now.key, false);
    assert.equal(now.mark, -1);
    assert.equal(now.char, 0);
  });

  it('decodes a letter once its last mark ends, and the space after a word', () => {
    assert.equal(morseAt(t, 12.9).decoded, 0);
    assert.equal(morseAt(t, 13).decoded, 1);
    assert.equal(morseAt(t, 37).decoded, 4); // Y, O, U and the space
    assert.equal(morseAt(t, t.message).decoded, 12);
  });

  it('comes round again after the pause, with the whole line through', () => {
    const pause = morseAt(t, t.message + 5);
    assert.equal(pause.key, false);
    assert.equal(pause.char, -1);
    const again = morseAt(t, t.length);
    assert.deepEqual(again, { pass: 1, u: 0, key: true, mark: 0, char: 0, decoded: 12 });
  });

  it('stands still with every character through and the key up', () => {
    const still = morseAt(t, stillUnits(t));
    assert.equal(still.decoded, 12);
    assert.equal(still.key, false);
  });
});

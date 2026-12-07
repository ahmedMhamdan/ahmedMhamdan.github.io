// The hidden station's Morse code (Ahmed, 2026-12-07): its line as a timeline of marks, shared by the LED wall
// (the lamp and the tape), the panel (the letters as they come through) and the speaker (the beeps), so all three
// keep step from the moment the dial locks. Pure: no DOM, so Node can test it (morse.test.ts).
// Timing is standard Morse: a dot is one unit, a dash three, one unit between the marks of a letter, three
// between letters, seven between words. After the line, a pause, then it comes round again.

export const MORSE = {
  unitMs: 90, // one unit: about 13 words a minute, slow enough to follow letter by letter
  tailUnits: 22, // silence after the line before it starts again (about 2 s)
  toneHz: 640, // the beep
} as const;

const CODE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
  K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
  U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
};

/** A character's dots and dashes ("-.--"), or undefined (a space, or a character Morse has no code for here). */
export const morseCode = (ch: string): string | undefined => CODE[ch.toUpperCase()];

/** One mark: a dot or a dash, in units from the start of the line. */
export interface Mark {
  at: number;
  len: number;
  /** The character of the line it belongs to (an index into the text). */
  char: number;
}

/** Where a character's marks start and end, in units; null for a space. */
export type Span = { at: number; end: number; code: string } | null;

export interface Timeline {
  text: string;
  marks: Mark[];
  /** One per character of the text. */
  spans: Span[];
  /** Units from the first mark to the end of the last. */
  message: number;
  /** One pass: the line and the pause after it. */
  length: number;
}

/** The line as marks in time. Spaces are word gaps; characters without a code are left out. */
export function timeline(text: string): Timeline {
  const marks: Mark[] = [];
  const spans: Span[] = [];
  let u = 0;
  let gap = 0; // the gap owed before the next mark: none at the start, then a letter's or a word's
  for (let i = 0; i < text.length; i++) {
    const code = morseCode(text[i]);
    if (!code) {
      spans.push(null);
      if (text[i] === ' ' && marks.length) gap = 7;
      continue;
    }
    u += gap;
    const at = u;
    [...code].forEach((m, j) => {
      if (j) u += 1;
      const len = m === '.' ? 1 : 3;
      marks.push({ at: u, len, char: i });
      u += len;
    });
    spans.push({ at, end: u, code });
    gap = 3;
  }
  return { text, marks, spans, message: u, length: u + MORSE.tailUnits };
}

export interface MorseNow {
  /** How many times the line has come round before this one (0: the first time). */
  pass: number;
  /** Units into this pass. */
  u: number;
  /** The key is down: the tone sounds and the lamp is lit. */
  key: boolean;
  /** The mark sounding (an index into marks), or -1. */
  mark: number;
  /** The character being keyed, from its first mark to the end of its last, or -1. */
  char: number;
  /** Characters come through: the first time, those whose last mark has ended (and the spaces after them);
   *  from then on, all of them. */
  decoded: number;
}

/** The line `units` after the lock. */
export function morseAt(t: Timeline, units: number): MorseNow {
  const pass = Math.max(0, Math.floor(units / t.length));
  const u = Math.max(0, units - pass * t.length);
  const mark = t.marks.findIndex((m) => u >= m.at && u < m.at + m.len);
  const char = t.spans.findIndex((s) => !!s && u >= s.at && u < s.end);
  let decoded = t.text.length;
  if (pass === 0) {
    decoded = 0;
    for (const s of t.spans) {
      if (s && u < s.end) break;
      decoded++;
    }
  }
  return { pass, u, key: mark >= 0, mark, char, decoded };
}

/** The still picture (reduced motion): just after the first pass's last mark, every character through. */
export const stillUnits = (t: Timeline) => t.message + 1;

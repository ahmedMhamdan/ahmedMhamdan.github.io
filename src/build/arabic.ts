// Arabic in LED dots (Ahmed, 2026-12-07): the station's name on the LCD and the words on the LED wall. Arabic
// letters join and change shape with their neighbours, so a dot font cannot spell them letter by letter, the way
// the 5×7 font spells English (src/scripts/ledfont.ts). Each word is set at build time by sharp's text renderer
// (Pango and HarfBuzz, which join and shape Arabic correctly) in Noto Kufi Arabic Bold, a square Kufi that keeps
// its shapes in dots (Ahmed chose it over Cairo from samples, 2026-12-07), at four times the size, then averaged
// down to the dot grid; the page carries the dots (src/lib/bits.ts) and the browser only lights them.
//
// Every word stands on one baseline in a box of the same height: an invisible reference that reaches above and below
// every letter (إألجي: the hamzas over and under the alef, the lam, the jeem's and the yeh's tails) is set beside it,
// after a zero-width non-joiner so the two never join, and the box is the two together. Pango draws the reference at
// an alpha of 1/65536, which is nothing in eight bits, and the empty columns are trimmed after. A word that reaches
// past the reference by a dot or more (a diacritic over a tall letter) fails the build, rather than standing on its own
// baseline.
// Words are set one at a time and laid side by side, right to left, with a gap for the space, so no space glyph
// (and no fallback font for one) is ever involved.
//
// The dots over and under the letters (the nuqtas: ت's two, ث's three) stand closer together than one LED, so averaged
// down with the rest they ran into one bar, and ت read as a letter with one wide dot (Ahmed, 2026-12-07). They are
// taken out of the letters before that, each where the font put it, and set again as square blocks of LEDs with at least
// one dark LED between two of them and between a nuqta and its letter (placeMarks).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { pack, type Dots, type PackedDots } from '../lib/bits.ts';
import { woffToSfnt } from '../og/woff.ts';

const FONT = 'Noto Kufi Arabic, Bold';
const REFERENCE = 'إألجي';
const ZWNJ = '‌';
/** Pixels per LED when a word is set: at 8 the nuqtas, a pixel or two apart, come out as separate shapes. */
const OVERSAMPLE = 8;
/** A dot is lit where the letters cover more than this share of it. */
const CUT = 0.42;

let fontfile: string | undefined;
/** The self-hosted WOFF (@fontsource/noto-kufi-arabic, a build dependency only) as a TTF for Pango, made once. */
function font() {
  if (fontfile) return fontfile;
  const dir = join(tmpdir(), 'ahmedmhamdan-arabic-dots');
  mkdirSync(dir, { recursive: true });
  const woff = join(process.cwd(), 'node_modules/@fontsource/noto-kufi-arabic/files/noto-kufi-arabic-arabic-700-normal.woff');
  fontfile = join(dir, 'noto-kufi-arabic-700.ttf');
  writeFileSync(fontfile, woffToSfnt(readFileSync(woff)));
  return fontfile;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Markup set in Kufi at a point size: its coverage (the alpha channel), cropped by Pango to the ink. */
async function set(markup: string, size: number) {
  const { data, info } = await sharp({ text: { text: markup, font: `${FONT} ${size}`, fontfile: font(), rgba: true, dpi: 72 } })
    .png()
    .toBuffer({ resolveWithObject: true });
  return { png: data, w: info.width, h: info.height };
}

/** The point size at which the reference is `rows × OVERSAMPLE` pixels tall, and its height there. */
const sizes = new Map<number, Promise<{ size: number; h: number }>>();
function sizeFor(rows: number) {
  let found = sizes.get(rows);
  if (!found) {
    found = (async () => {
      const goal = rows * OVERSAMPLE;
      let size = goal;
      let h = 0;
      for (let i = 0; i < 6; i++) {
        h = (await set(REFERENCE, size)).h;
        if (h === goal) break;
        size = (size * goal) / h;
      }
      return { size, h };
    })();
    sizes.set(rows, found);
  }
  return found;
}

/** A nuqta where the font set it: its centre, in LEDs. */
export interface Mark {
  x: number;
  y: number;
}

/**
 * Finds the nuqtas in a word's coverage (`w` × `h`, one byte a pixel) and takes them out of it. A nuqta is a shape on
 * its own, small (under a seventh of the box's height), about square, and nearly filled; the hamza and the comma are
 * not filled enough to pass. Returns their centres in LEDs (`sx`, `sy`: pixels per LED) and their side in pixels.
 */
function takeMarks(alpha: Uint8Array, w: number, h: number, sx: number, sy: number) {
  // Every shape labelled first, so that taking a nuqta out never touches a shape not yet found.
  const label = new Int32Array(w * h).fill(-1);
  const shapes: { id: number; n: number; x0: number; y0: number; x1: number; y1: number }[] = [];
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (alpha[i] < 128 || label[i] >= 0) continue;
    const id = i;
    let n = 0;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    label[i] = id;
    stack.push(i);
    while (stack.length) {
      const j = stack.pop()!;
      n++;
      const x = j % w;
      const y = (j - x) / w;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const k = yy * w + xx;
          if (alpha[k] >= 128 && label[k] < 0) {
            label[k] = id;
            stack.push(k);
          }
        }
    }
    shapes.push({ id, n, x0, y0, x1, y1 });
  }
  const marks: (Mark & { side: number })[] = [];
  for (const { id, n, x0, y0, x1, y1 } of shapes) {
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    const square = bw <= bh * 1.4 && bh <= bw * 1.4;
    if (!square || bh > h / 7 || n < 0.75 * bw * bh) continue;
    marks.push({ x: (x0 + x1 + 1) / 2 / sx, y: (y0 + y1 + 1) / 2 / sy, side: Math.max(bw, bh) });
    // Out of the letters, with its soft edge (two pixels round it that no other shape owns).
    for (let y = Math.max(0, y0 - 2); y <= Math.min(h - 1, y1 + 2); y++)
      for (let x = Math.max(0, x0 - 2); x <= Math.min(w - 1, x1 + 2); x++) {
        const k = y * w + x;
        if (label[k] === id || label[k] < 0) alpha[k] = 0;
      }
  }
  return marks;
}

/**
 * Sets nuqtas into a grid of LEDs (`cols` × `rows`, 1 lit) as squares `side` LEDs wide, each as near its centre as it
 * can stand with a dark LED all round it: two that would touch move apart (side by side apart sideways, one over the
 * other apart up and down), and one that would touch its letter moves away from the letters' middle.
 */
export function placeMarks(grid: Uint8Array, cols: number, rows: number, marks: Mark[], side: number) {
  const at = marks.map((m) => ({ x: Math.round(m.x - side / 2), y: Math.round(m.y - side / 2), cx: m.x, cy: m.y }));
  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max - side);
  const near = (a: (typeof at)[number], b: (typeof at)[number]) => Math.abs(a.x - b.x) <= side && Math.abs(a.y - b.y) <= side;
  for (let round = 0; round < 8; round++) {
    let moved = false;
    for (let i = 0; i < at.length; i++)
      for (let j = i + 1; j < at.length; j++) {
        const [a, b] = [at[i], at[j]];
        if (!near(a, b)) continue;
        moved = true;
        if (Math.abs(a.cx - b.cx) >= Math.abs(a.cy - b.cy)) {
          // Even about their middle, which keeps ث's top nuqta centred over the two.
          const [l, r] = a.cx <= b.cx ? [a, b] : [b, a];
          l.x = Math.round((l.cx + r.cx) / 2 - side - 0.5);
          r.x = l.x + side + 1;
        } else {
          const [t, u] = a.cy <= b.cy ? [a, b] : [b, a];
          const need = side + 1 - (u.y - t.y);
          if (t.cy < rows / 2) t.y -= need;
          else u.y += need;
        }
      }
    if (!moved) break;
  }
  for (const p of at) {
    p.x = clamp(p.x, cols);
    p.y = clamp(p.y, rows);
  }
  // Away from the letters: a dark LED between a nuqta and any lit LED of theirs, when there is room. A letter's
  // nuqtas (those a gap or two apart) move together, so ت's two stay level.
  const touches = (p: (typeof at)[number], dy: number) => {
    for (let y = p.y + dy - 1; y <= p.y + dy + side; y++)
      for (let x = p.x - 1; x <= p.x + side; x++) if (x >= 0 && y >= 0 && x < cols && y < rows && grid[y * cols + x]) return true;
    return false;
  };
  const group = at.map((_, i) => i);
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])));
  for (let i = 0; i < at.length; i++)
    for (let j = i + 1; j < at.length; j++)
      if (Math.abs(at[i].x - at[j].x) <= side + 2 && Math.abs(at[i].y - at[j].y) <= side + 2) group[root(j)] = root(i);
  for (const g of new Set(at.map((_, i) => root(i)))) {
    const members = at.filter((_, i) => root(i) === g);
    const step = members.reduce((sum, p) => sum + p.cy, 0) / members.length < rows / 2 ? -1 : 1;
    let dy = 0;
    while (Math.abs(dy) < 2 && members.some((p) => touches(p, dy))) {
      const next = dy + step;
      if (members.some((p) => p.y + next < 0 || p.y + next + side > rows)) break;
      dy = next;
    }
    if (members.some((p) => touches(p, dy))) dy = 0;
    for (const p of members) p.y += dy;
  }
  for (const p of at) for (let y = p.y; y < p.y + side; y++) for (let x = p.x; x < p.x + side; x++) grid[y * cols + x] = 1;
  return grid;
}

/** One word in dots, `rows` tall, its empty columns trimmed. */
async function word(text: string, rows: number): Promise<Dots> {
  const { size, h } = await sizeFor(rows);
  const r = await set(`<span foreground="#fff">${esc(text)}${ZWNJ}</span><span alpha="1">${REFERENCE}</span>`, size);
  // Pango rounds each span's box on its own, so the two may differ by a pixel or two: less than a dot is no matter.
  if (Math.abs(r.h - h) >= OVERSAMPLE)
    throw new Error(`Arabic dots: "${text}" reaches above or below the letters of "${REFERENCE}" (${r.h} px, not ${h}).`);
  const cols = Math.max(1, Math.round(r.w / OVERSAMPLE));
  const alpha = new Uint8Array(await sharp(r.png).extractChannel(3).raw().toBuffer());
  const marks = takeMarks(alpha, r.w, r.h, r.w / cols, r.h / rows);
  const data = await sharp(alpha, { raw: { width: r.w, height: r.h, channels: 1 } })
    .resize(cols, rows, { fit: 'fill', kernel: 'cubic' })
    .extractChannel(0)
    .raw()
    .toBuffer();
  const grid = new Uint8Array(cols * rows);
  for (let i = 0; i < grid.length; i++) grid[i] = data[i] / 255 > CUT ? 1 : 0;
  if (marks.length) {
    // One size for every nuqta in the word: the font's, in LEDs (one at 11 and 14 rows, two at 21).
    const sides = marks.map((m) => m.side).sort((a, b) => a - b);
    placeMarks(grid, cols, rows, marks, Math.max(1, Math.round(sides[sides.length >> 1] / (r.h / rows))));
  }
  const empty = (x: number) => {
    for (let y = 0; y < rows; y++) if (grid[y * cols + x]) return false;
    return true;
  };
  let x0 = 0;
  let x1 = cols - 1;
  while (x0 < x1 && empty(x0)) x0++;
  while (x1 > x0 && empty(x1)) x1--;
  const w = x1 - x0 + 1;
  const m = new Uint8Array(w * rows);
  for (let y = 0; y < rows; y++) m.set(grid.subarray(y * cols + x0, y * cols + x1 + 1), y * w);
  return { w, h: rows, m };
}

/** The gap a space leaves between two words, in dots. */
export const spaceOf = (rows: number) => Math.max(2, Math.round(rows * 0.3));

const made = new Map<string, Promise<Dots>>();
/** Arabic words in dots, `rows` tall: the first word on the right. */
export function arabicDots(text: string, rows: number): Promise<Dots> {
  const key = `${rows}|${text}`;
  let dots = made.get(key);
  if (!dots) {
    if (/[A-Za-z]/.test(text)) throw new Error(`Arabic dots: "${text}" has Latin letters; the dots set Arabic only.`);
    dots = (async () => {
      const words = await Promise.all(text.trim().split(/\s+/).map((t) => word(t, rows)));
      const gap = spaceOf(rows);
      const w = words.reduce((sum, d) => sum + d.w, 0) + gap * (words.length - 1);
      const m = new Uint8Array(w * rows);
      let right = w;
      for (const d of words) {
        const x0 = right - d.w;
        for (let y = 0; y < rows; y++) m.set(d.m.subarray(y * d.w, y * d.w + d.w), y * w + x0);
        right = x0 - gap;
      }
      return { w, h: rows, m };
    })();
    made.set(key, dots);
  }
  return dots;
}

export const packedArabic = async (text: string, rows: number): Promise<PackedDots> => pack(await arabicDots(text, rows));

// The LCD's name row on an Arabic page (2026-12-07): a grid of LCD.cols × LCD.rows dots where the station's name,
// shaped at build time (src/build/arabic.ts), stands against the right edge, as Arabic reads. The ghost dots are a
// CSS grid (Radio.astro); the lit ones one SVG path, drawn again only when they change (src/scripts/readouts.ts).
import type { Dots } from './bits.ts';
import { LCD } from './dial.ts';

/** A dot's side, as a share of the pitch: the English cells' dots are 0.79 × 0.81 of theirs (tools/make-radiodot.py). */
export const DOT_SIZE = 0.78;
const INSET = +((1 - DOT_SIZE) / 2).toFixed(2);

/** An empty row: 1 where a dot is lit. */
export const blankRow = () => new Uint8Array(LCD.cols * LCD.rows);

/** Dots into the row, their right edge at column `right` (exclusive) and their top at `top`; what falls outside is cut. */
export function putDots(row: Uint8Array, d: Dots, right: number, top = 0) {
  for (let y = 0; y < d.h; y++)
    for (let x = 0; x < d.w; x++) {
      const cx = right - d.w + x;
      const cy = top + y;
      if (d.m[y * d.w + x] && cx >= 0 && cx < LCD.cols && cy >= 0 && cy < LCD.rows) row[cy * LCD.cols + cx] = 1;
    }
  return row;
}

/** Lit dots (1 where lit, `w` to a row) as an SVG path in their own units (one per dot), for <svg viewBox="0 0 w h">. */
export function dotsPath(m: ArrayLike<number>, w: number) {
  let d = '';
  for (let i = 0; i < m.length; i++)
    if (m[i]) d += `M${(i % w) + INSET} ${Math.floor(i / w) + INSET}h${DOT_SIZE}v${DOT_SIZE}h-${DOT_SIZE}z`;
  return d;
}

/** The row's lit dots as an SVG path, for <svg viewBox="0 0 cols rows">. */
export const rowPath = (row: Uint8Array) => dotsPath(row, LCD.cols);

/**
 * The name while the dial searches, as the English cells re-roll their letters (src/lib/tuning.ts, keyReadout): each
 * lit dot comes through with the signal's strength, and over a weak signal stray dots flicker where the name stands.
 * Locked, the name stands whole; with no signal the row is dark.
 */
export function nameRow(name: Dots | null, strength: number, locked: boolean, rnd: () => number) {
  const row = blankRow();
  if (!name) return row;
  putDots(row, name, LCD.cols);
  if (locked) return row;
  const keep = strength * 0.8;
  const stray = strength > 0.15 ? 0.12 * strength : 0;
  const x0 = LCD.cols - name.w;
  for (let i = 0; i < row.length; i++) {
    if (i % LCD.cols < x0) continue;
    row[i] = row[i] ? (rnd() < keep ? 1 : 0) : rnd() < stray ? 1 : 0;
  }
  return row;
}

/** The volume, as the English cells' "VOLUME 40": the word on the right, the number left of it standing on its baseline. */
export function volumeRow(word: Dots, number: Dots, baseline: number) {
  const row = putDots(blankRow(), word, LCD.cols);
  const gap = Math.max(2, Math.round(LCD.rows * 0.3));
  return putDots(row, number, LCD.cols - word.w - gap, baseline - number.h + 1);
}

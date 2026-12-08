// Geometry of the dial scale SVG inside the dial window, in the radio's own pixels (the whole radio
// scales as one object). Used at build time by Radio.astro and at run time by the tuner, so the
// needle the script moves lines up with the scale the page was rendered with.
// Mirrors the mock's canvas: padding 6/12, band key column 78px, lines of 38.4px. Six lines since
// 2026-12-05 (one per band, two for WORK; src/lib/dial.ts, LINES), so the scale is one line taller than the
// mock's 204px: each line keeps the mock's height, and the names on neighbouring lines stay 24px or more
// apart on a scaled radio (WCAG 2.5.8).
import { HI, LINES, lineOf, linePosition } from './dial.ts';

export const W = 408;
export const H = 242.4;
const PAD_X = 12;
const PAD_Y = 6;
const KEY_W = 78;
const LINE_H = (H - 2 * PAD_Y) / LINES.length;
const TRACK_X = PAD_X + KEY_W;
const TRACK_W = W - 2 * PAD_X - KEY_W;

const n2 = (v: number) => +v.toFixed(2);
const lineTop = (line: number) => PAD_Y + line * LINE_H;
const baseline = (line: number) => lineTop(line) + LINE_H - 11;

/** Tick colours: the active line's ticks are lit at 55%, the others are ghost ticks. CSS colours (global.css),
 * set as the style's fill so they follow a song's colour. */
export const TICK_ON = 'var(--tick-on)';
export const TICK_OFF = 'var(--ghost)';
/** Station mark colours: locked, on the active band, elsewhere. */
export const MARK_LOCK = 'var(--amber)';
export const MARK_ON = 'var(--lit)';
export const MARK_OFF = 'var(--mark-off)';

/** 41 ticks across one line, a major tick every 10. */
export function tickPath(line: number): string {
  let d = '';
  for (let t = 0; t <= 40; t++) {
    const x = TRACK_X + (t / 40) * TRACK_W;
    const h = t % 10 === 0 ? 10 : 5;
    d += `M${n2(x - 1)} ${n2(baseline(line) - h)}h2v${h}h-2z`;
  }
  return d;
}

/** The top of a station mark: on the scale line, from the top of the long ticks down, under the station's name
 *  (2026-12-08; it stood higher, among the name's letters, and hid parts of them). */
const markTop = (line: number) => baseline(line) - 10;

/** Top-left corner of a 5×6px station mark. */
export function markAt(freq: number) {
  return { x: n2(TRACK_X + linePosition(freq) * TRACK_W - 2.5), y: n2(markTop(lineOf(freq))) };
}

/**
 * The end of the dial (src/lib/dial.ts, END): a small arrow just past the end of the last line's track, level
 * with the station marks, pointing on. The needle there stands at its base.
 */
export function endArrow(): string {
  const x = TRACK_X + TRACK_W + 3;
  const y = markTop(LINES.length - 1);
  return `M${n2(x)} ${n2(y - 2.5)}L${n2(x + 7)} ${n2(y + 3)}L${n2(x)} ${n2(y + 8.5)}z`;
}

/**
 * The frequency under a point of the scale (viewBox units), for drag-to-tune on the dial window:
 * the line under the point (and its band row), and the place along that line's track. Points outside
 * the scale clamp to the nearest line and the ends of its track.
 */
export function freqAtPoint(x: number, y: number): { row: number; line: number; freq: number } {
  const line = Math.max(0, Math.min(LINES.length - 1, Math.floor((y - PAD_Y) / LINE_H)));
  const along = Math.max(0, Math.min(1, (x - TRACK_X) / TRACK_W));
  const { band, lo, hi } = LINES[line];
  return { row: band, line, freq: Math.min(HI, lo + along * (hi - lo)) };
}

/** Horizontal position of the needle for a frequency (on its own line). */
export function needleX(f: number): number {
  return n2(TRACK_X + linePosition(f) * TRACK_W);
}

/**
 * Needle drawn at x = 0 (the caller translates it): dashes 4px on, 3px off from the top line to the
 * bottom one; 4px wide and solid red inside the active line, 2px wide and faint elsewhere.
 */
export function needlePaths(activeLine: number) {
  let inRow = '';
  let outRow = '';
  for (let y = PAD_Y + 6; y < lineTop(LINES.length - 1) + LINE_H - 4; y += 7) {
    if (y >= lineTop(activeLine) && y <= lineTop(activeLine) + LINE_H) inRow += `M-2 ${n2(y)}h4v4h-4z`;
    else outRow += `M-1 ${n2(y)}h2v4h-2z`;
  }
  return { inRow, outRow };
}

// A rolling billboard on the LED wall (Ahmed, 2026-12-07: ELANCER's and JAWLA's pictures "go down and then
// restart"): the picture slides down into place, holds, slides on down out of the wall, the wall stays dark a
// moment, and it comes round again. Pure timing, so it is unit tested (roll.test.ts); src/scripts/wall.ts draws it.

/** Seconds of each part of one turn. */
export const ROLL = { in: 1.1, hold: 4, out: 1.1, gap: 0.5 } as const;
export const ROLL_TURN = ROLL.in + ROLL.hold + ROLL.out + ROLL.gap;

/**
 * Where the picture stands `sec` seconds after it began rolling, on a stage `rows` LEDs tall: its top row's offset
 * in rows (negative above the stage, 0 in place, positive sliding out below), whether it is still coming in (its
 * leading edge is drawn as the reveal's scan line), or null while the wall is dark between turns.
 */
export function rollAt(sec: number, rows: number): { off: number; entering: boolean } | null {
  const c = ((sec % ROLL_TURN) + ROLL_TURN) % ROLL_TURN;
  if (c < ROLL.in) {
    const k = c / ROLL.in;
    return { off: Math.round(-rows * Math.pow(1 - k, 3)) || 0, entering: true };
  }
  if (c < ROLL.in + ROLL.hold) return { off: 0, entering: false };
  if (c < ROLL.in + ROLL.hold + ROLL.out) {
    const k = (c - ROLL.in - ROLL.hold) / ROLL.out;
    return { off: Math.round(rows * k * k * k), entering: false };
  }
  return null;
}

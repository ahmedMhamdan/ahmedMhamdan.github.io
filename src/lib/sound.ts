// Pure sound and player math shared by the client audio (src/scripts/audio.ts, player.ts), the player
// markup and the tests (sound.test.ts). Numbers: docs/design/direction.md, "Sound". No DOM, no Astro imports.
import { TUNING } from './dial.ts';

export const SOUND = {
  volume: 0.4, // default volume (Ahmed, 2026-11-28), until the visitor sets one
  noiseSeconds: 2, // white noise loop
  noiseHz: 2200, // static: bandpass centre
  noiseQ: 0.5,
  fftSize: 256, // analyser: 128 bins of about 170 Hz
  click: { hz: 1300, gain: 0.04, ms: 35 }, // lock click: square wave, exponential fade
  marqueeCells: 12,
  marqueeMs: 240, // the marquee advances one cell this often while playing
} as const;

/** The radio's own colours (global.css --lit and --ground), shown while no song has played. */
export const RADIO_COLOR = { lit: '#ff3b1f', ground: '#121110' } as const;

/** Hex colour (#rrggbb) to 0..255 channels. */
export function rgbOf(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export interface SoundInput {
  /** Signal strength 0..1 and MHz to the nearest station (the tuner's). */
  strength: number;
  dist: number;
  locked: boolean;
  /** How fast the dial moves, 0..1 (movingFrom). */
  moving: number;
  /** DIAL FX on. */
  fx: boolean;
}

/** Where every parameter of the radio sound heads on this frame. */
export interface SoundTargets {
  noise: number; // static gain
  whistleHz: number;
  whistle: number; // heterodyne whistle gain
  highpass: number; // Hz
  lowpass: number; // Hz
  music: number; // music gain before the volume
}

/** Dial speed as the mock measures it (MHz per 60 Hz frame, smoothed) to 0..1. */
export const movingFrom = (speed: number) => Math.min(1, speed * 40);

/**
 * The radio's sound for one frame: static and a whistle between stations, the music muffled and thinned
 * the weaker the signal. With DIAL FX off the music plays clean and the dial is silent.
 */
export function soundTargets({ strength, dist, locked, moving, fx }: SoundInput): SoundTargets {
  const on = fx ? 1 : 0;
  const span = TUNING.strengthSpan;
  const still = locked && moving < 0.05;
  const whistle = dist > 0.02 && dist < span ? (1 - dist / span) * 0.018 : 0;
  const c = fx ? (locked ? 1 : strength * 0.8) : 1; // clarity
  return {
    noise: still ? 0 : on * ((1 - strength) * 0.09 + moving * 0.05),
    whistleHz: 220 + dist * 5200,
    whistle: on * whistle,
    highpass: 20 + (1 - c) * 650,
    lowpass: 1500 + c * c * 17000,
    music: 0.3 + 0.7 * c,
  };
}

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Volume knob rotation in degrees: −135° (silent) to +135° (full). */
export const volumeAngle = (v: number) => -135 + clamp01(v) * 270;

/** One full sweep of the volume knob (270°) in radians. */
export const VOLUME_SWEEP = 1.5 * Math.PI;

/** LED dots in the volume ring on the speaker's rim, over the knob's 270°, the gap at the bottom. */
export const VOLUME_DOTS = 31;

/** Centre of ring dot i on a circle of radius r around (c, c), clockwise from −135° (the bottom left). */
export function volumeDot(i: number, r: number, c: number) {
  const a = ((135 + (i * 270) / (VOLUME_DOTS - 1)) * Math.PI) / 180;
  return { x: c + r * Math.cos(a), y: c + r * Math.sin(a) };
}

/** How many of n dots light for volume v: none when silent, the first as soon as there is any sound. */
export const volumeLit = (v: number, n: number = VOLUME_DOTS) => (v <= 0 ? 0 : Math.min(n, 1 + Math.floor(clamp01(v) * (n - 1) + 1e-9)));

/** The LCD's station key while the volume turns: "VOLUME 40" (nine cells, the number to the right). */
export const volumeReadout = (v: number) => `VOLUME${String(Math.round(clamp01(v) * 100)).padStart(3, ' ')}`;

/**
 * Fades (Ahmed, 2026-11-28). The first song of a visit comes up from silence over 4 s; a resume after a
 * pause eases in, a pause eases out. Only the music fades: static and the lock click follow the dial.
 */
export const FADE = { introMs: 4000, resumeMs: 500, pauseMs: 200, takeMs: 150 } as const;

/** A fade of the music's level (0..1 of the set volume) from `from` to `to`, starting at `at`, over `sec`. */
export interface Fade {
  from: number;
  to: number;
  at: number;
  sec: number;
  /** The first song's fade-in: the level follows p² of the time, so it creeps in and the end rises fastest. */
  intro: boolean;
}

/** The music's level at time t (same clock as `at`). */
export function fadeLevel(f: Fade, t: number): number {
  const p = f.sec > 0 ? clamp01((t - f.at) / f.sec) : 1;
  return f.from + (f.to - f.from) * (f.intro ? p * p : p);
}

/** What the volume ring shows ms into the first song's fade-in, 0..1 of the set volume: it fills evenly. */
export const introShown = (ms: number) => clamp01(ms / FADE.introMs);

/**
 * The marquee: 12 dot-matrix cells of the track title, `step` cells along. Letters, digits, space and
 * - ' ( ) + , & ? / (square brackets become round ones); a "." is a point after the cell before it, so it
 * takes no cell of its own. Anything else is left out.
 */
export function marqueeCells(title: string, step: number): string {
  const text = `   ${title
    .toUpperCase()
    .replace(/[’‘]/g, "'")
    .replace(/\[/g, '(')
    .replace(/\]/g, ')')
    .replace(/[^A-Z0-9 .\-'()+,&?/]/g, '')}   `;
  const cells = (text.match(/[^.]\.?|\./g) ?? []).map((c) => (c === '.' ? '!.' : c.replace(' ', '!')));
  const n = cells.length;
  if (!n) return '!'.repeat(SOUND.marqueeCells);
  const k = ((step % n) + n) % n;
  return Array.from({ length: SOUND.marqueeCells }, (_, i) => cells[(k + i) % n]).join('');
}

/** Elapsed time as "mm:ss" in seven-segment cells ("!" blanks a leading zero; minutes wrap at 100). */
export function timeCells(seconds: number): string {
  const sec = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${String(Math.floor(sec / 60) % 100).padStart(2, '!')}:${String(sec % 60).padStart(2, '0')}`;
}

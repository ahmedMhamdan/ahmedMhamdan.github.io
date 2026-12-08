// The dial model shared by content validation, pages and (later) the client tuner.
// Numbers come from the approved reference mock: docs/design/reference/g-radio-wall.html
import type { PackedDots } from './bits.ts';

export const LO = 88; // MHz, left end of band 1
export const HI = 108; // MHz, right end of band 5
export const PER = 4; // MHz per band row

/**
 * The end of the dial (Ahmed, 2026-12-02): a small arrow at the end of the last row, past the last station.
 * The tuner treats it like a station (AFC pulls onto it, and it locks), and there the LED wall says goodbye.
 */
export const END = HI;

// Each band's name in English and Arabic (drafts until Ahmed approves them, 2026-12-07).
export const BANDS = [
  { id: 'me', label: 'ME', ar: 'أنا' },
  { id: 'work', label: 'WORK', ar: 'شغلي' },
  { id: 'security', label: 'SECURITY', ar: 'الأمن' },
  // On the dial, a two-word label stands on two lines: POETRY over WRITING (Ahmed, 2026-12-01). `lines` are the
  // two lines; what stands between them in the label is said, not shown (" & ", or the space in Arabic).
  { id: 'poetry', label: 'POETRY & WRITING', ar: 'شعر وكتابة', lines: { en: ['POETRY', 'WRITING'], ar: ['شعر', 'وكتابة'] } },
  { id: 'contact', label: 'CONTACT', ar: 'تواصل' },
] as const;

export type BandId = (typeof BANDS)[number]['id'];

/**
 * Bands printed on more than one line of the dial, like a radio's bandspread (Ahmed, 2026-12-05): WORK's
 * five stations stand on two lines of 2 MHz each, three then two, so their names have room.
 */
const SPREAD: Partial<Record<BandId, number>> = { work: 2 };

/** A printed line of the dial scale: its band row (0–4) and the stretch of the dial it shows. */
export interface DialLine {
  band: number;
  lo: number;
  hi: number;
}

/** The dial's lines, top to bottom: one per band, two for WORK (six in all). */
export const LINES: DialLine[] = BANDS.flatMap((b, band) => {
  const parts = SPREAD[b.id] ?? 1;
  const lo = LO + band * PER;
  return Array.from({ length: parts }, (_, i) => ({ band, lo: lo + (i * PER) / parts, hi: lo + ((i + 1) * PER) / parts }));
});

/** Line of the dial (0–5) under a frequency; 108.0 belongs to the last line. */
export function lineOf(freq: number): number {
  let i = 0;
  while (i < LINES.length - 1 && freq >= LINES[i + 1].lo) i++;
  return i;
}

/** 0..1 position of a frequency along its line. */
export function linePosition(freq: number): number {
  const { lo, hi } = LINES[lineOf(freq)];
  return (freq - lo) / (hi - lo);
}

/** The LED wall's scenes (src/scripts/wall.ts): PHOTOS' camera, CAPRI's face in a chat, JARVIS's growing graph, and
 *  the hidden station's Morse (a lamp that blinks it and a tape that records it). */
export const SCENES = ['camera', 'capri', 'jarvis', 'morse'] as const;
export type Scene = (typeof SCENES)[number];
export const BAND_IDS = BANDS.map((b) => b.id) as [BandId, ...BandId[]];

/** What the client tuner knows about a station (embedded as JSON in every page, in dial order). */
export interface StationInfo {
  id: string;
  /** Band row, 0–4. */
  row: number;
  /** The band's name and the station's in the page's language, for the stage head: "WORK", "ELANCER". */
  band: string;
  label: string;
  /** The LCD's dot-matrix cells (English letters; the Arabic page shows `dots` instead). */
  key: string;
  /** Arabic pages: the station's name in the LCD's dots (src/build/arabic.ts), LCD.rows tall. */
  dots?: PackedDots;
  freq: number;
  path: string;
  /** Document title of the station's page. */
  title: string;
  /** Spoken name for assistive text: "Work, Elancer". */
  name: string;
  /** Small copy of the station's image, shown on the LED wall as a billboard while tuned (absent: band animation). */
  billboard?: string;
  /** The billboard is a logo on a transparent ground: shown whole, lit where it is drawn, at full brightness. */
  logo?: true;
  /** The billboard rolls down the wall and comes round again (src/scripts/wall.ts, ROLL). */
  roll?: true;
  /** ME band: the words the LED wall scrolls (absent: the site name). */
  wall?: string;
  /** The LED wall's scene for this station, in place of a billboard or the band's animation. */
  scene?: Scene;
  /** Not printed on the dial: seek passes it by (src/lib/tuning.ts). */
  hidden?: true;
  /** The line it sends in Morse code (src/lib/morse.ts). */
  morse?: string;
}

/**
 * Arabic in dots (2026-12-07). The LCD's name row is 14 dots tall on an Arabic page, twice the English letters (its
 * case is taller by as much), and as wide as the English row's nine cells. The LED wall's words are 21, 14 or 11
 * dots tall: the tallest that fits.
 */
export const LCD = { rows: 14, cols: 54 } as const;
export const WALL_ROWS = [21, 14, 11] as const;

/** What an Arabic page adds for the LCD and the wall (embedded with the stations). */
export interface PageDots {
  /** The LCD at the end of the dial, and the word before the volume. */
  end: PackedDots;
  volume: PackedDots;
  /** The LCD row of the Arabic letters' baseline, where the volume's digits stand. */
  baseline: number;
  /** The wall's words, each at WALL_ROWS' sizes, tallest first. */
  wall: Record<string, PackedDots[]>;
}

/** Tuner behaviour constants (reference mock; docs/design/direction.md, "Tuning model"). */
export const TUNING = {
  ease: 0.075, // per 60 Hz frame: exponential approach of f toward target
  snapWithin: 0.002, // MHz: f jumps to target when this close
  lockWithin: 0.06, // MHz: station counts as locked
  afcWithin: 0.35, // MHz: auto frequency control snaps to the nearest station when the dial rests
  afcMin: 0.004, // MHz: closer than this, AFC has nothing to correct
  afcSettled: 0.01, // MHz: |target - f| below this counts as resting
  afcRestMs: 420, // the dial must rest this long before AFC snaps
  strengthSpan: 0.4, // MHz: signal strength = 1 - distance / strengthSpan
  mhzPerTurn: 2, // one full turn of the tuning knob
  wheelMhzPerPx: 0.0025, // mouse wheel on the dial window or knob
  keyStep: 0.1, // MHz: arrow keys on the focused knob
  seekGap: 0.05, // MHz: seek skips a station closer than this to the dial
  keyReadoutMs: 70, // the station key readout re-rolls this often while searching
} as const;

/** Band row (0–4) under a frequency; 108.0 belongs to the last row. */
export const rowOf = (freq: number) => Math.max(0, Math.min(BANDS.length - 1, Math.floor((freq - LO) / PER)));

export const clampFreq = (freq: number) => Math.max(LO, Math.min(HI, freq));

/** Stations must be further apart than two AFC radii, or AFC would fight between them. */
export const MIN_SPACING = 0.8; // MHz: 2 × afcWithin (0.35) + margin

export const bandIndex = (band: BandId) => BAND_IDS.indexOf(band);

export const bandRange = (band: BandId) => {
  const lo = LO + bandIndex(band) * PER;
  return { lo, hi: lo + PER };
};

/** A gap between two frequencies, rounded to 0.01 MHz so float error (93.0 - 92.2 = 0.7999…) is not a fault. */
const gapMHz = (lo: number, hi: number) => Math.round((hi - lo) * 100) / 100;

/** Throws at build time if two stations sit too close together, or the last one too close to the end of the dial. */
export function assertSpacing<T extends { id: string; data: { freq: number } }>(stations: T[]): T[] {
  const sorted = [...stations].sort((a, b) => a.data.freq - b.data.freq);
  const last = sorted.at(-1);
  if (last && gapMHz(last.data.freq, END) < MIN_SPACING) {
    throw new Error(`Station "${last.id}" is ${(END - last.data.freq).toFixed(2)} MHz from the end of the dial; minimum is ${MIN_SPACING} MHz.`);
  }
  for (let i = 1; i < sorted.length; i++) {
    const gap = gapMHz(sorted[i - 1].data.freq, sorted[i].data.freq);
    if (gap < MIN_SPACING) {
      throw new Error(
        `Stations "${sorted[i - 1].id}" and "${sorted[i].id}" are ${gap.toFixed(2)} MHz apart; minimum is ${MIN_SPACING} MHz.`,
      );
    }
  }
  return sorted;
}

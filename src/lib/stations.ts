import { getImage } from 'astro:assets';
import { getCollection, type CollectionEntry } from 'astro:content';
import { arabicDots, packedArabic } from '../build/arabic';
import { pack } from './bits';
import { BANDS, LCD, WALL_ROWS, assertSpacing, bandIndex, type BandId, type PageDots, type StationInfo } from './dial';
import { localPath, type Lang } from './i18n';
import { strings } from './ui';

export type Station = CollectionEntry<'stations'>;
type StationAr = CollectionEntry<'stationsAr'>;

/** The station served at "/" (and "/ar/"). */
export const HOME_ID = 'me/about';

export const stationPath = (id: string, lang: Lang = 'en') => localPath(id === HOME_ID ? '/' : `/${id}/`, lang);

/** The station's link-preview card (src/pages/og/[name].png.ts): /og/work-elancer.png, /og/ar-work-elancer.png. */
export const cardName = (id: string, lang: Lang = 'en') => `${lang === 'ar' ? 'ar-' : ''}${id.replace(/\//g, '-')}`;
export const cardPath = (id: string, lang: Lang = 'en') => `/og/${cardName(id, lang)}.png`;

/**
 * All stations in dial order (low to high frequency), in a language. Fails the build on bad spacing, broken action
 * and link targets, and an Arabic version that is missing a station or does not match its English file.
 */
export async function getStations(lang: Lang = 'en'): Promise<Station[]> {
  const english = assertSpacing(await getCollection('stations'));
  const stations = lang === 'ar' ? await arabic(english) : english;
  const ids = new Set(stations.map((s) => s.id));
  for (const b of BANDS) {
    if (!firstOfBand(stations, b.id)) throw new Error(`Band "${b.id}" has no station printed on the dial.`);
  }
  if (stations.find((s) => s.id === HOME_ID)?.data.hidden) throw new Error(`The home station "${HOME_ID}" cannot be hidden.`);
  for (const s of stations) {
    for (const a of s.data.actions) {
      if (a.to && !ids.has(a.to)) throw new Error(`Station "${s.id}": action "${a.label}" points to unknown station "${a.to}".`);
    }
    for (const p of ledeParts(s.data.lede ?? '')) {
      if (p.to && !p.to.includes('/') && !p.to.includes(':') && !ids.has(p.to))
        throw new Error(`Station "${s.id}": the lede links "${p.text}" to unknown station "${p.to}".`);
    }
  }
  return stations;
}

let arabicStations: Promise<Station[]> | undefined;
/** The stations with their Arabic words (src/content/ar/stations/) laid over the English files. */
function arabic(english: Station[]) {
  arabicStations ??= (async () => {
    const words = new Map((await getCollection('stationsAr')).map((a) => [a.id, a]));
    for (const id of words.keys())
      if (!english.some((s) => s.id === id)) throw new Error(`Arabic station "${id}" has no English station of the same name.`);
    return english.map((s) => {
      const ar = words.get(s.id);
      if (!ar) throw new Error(`Station "${s.id}" has no Arabic version (src/content/ar/stations/${s.id}.md).`);
      return localize(s, ar);
    });
  })();
  return arabicStations;
}

/** One station's English file with its Arabic words: the structure from the first, every word from the second. */
function localize(en: Station, ar: StationAr): Station {
  const e = en.data;
  const a = ar.data;
  const fail = (what: string) => {
    throw new Error(`Arabic station "${en.id}": ${what}.`);
  };
  const same = (what: string, english: unknown[], arabic: unknown[]) => {
    if (english.length !== arabic.length) fail(`${what} has ${arabic.length} entries, the English ${english.length}`);
  };
  const needs = (what: keyof typeof a & keyof typeof e) => {
    if (e[what] && !a[what]) fail(`${what} is missing (the English station has one)`);
  };
  (['lede', 'wall', 'tag', 'imageAlt', 'imageCaption', 'morse'] as const).forEach(needs);
  same('facts', e.facts, a.facts);
  same('actions', e.actions, a.actions);
  same('chapters', e.chapters, a.chapters);
  same('projects', e.projects, a.projects);
  same('gallery', e.gallery, a.gallery);
  return {
    ...en,
    body: ar.body,
    rendered: ar.rendered,
    filePath: ar.filePath,
    data: {
      ...e,
      name: a.name,
      title: a.title,
      kicker: a.kicker,
      wall: a.wall,
      lede: a.lede,
      tag: a.tag,
      imageAlt: a.imageAlt,
      imageCaption: a.imageCaption,
      morseWords: a.morse,
      placeholder: e.placeholder || a.placeholder,
      facts: e.facts.map((f, i) => ({ ...f, label: a.facts[i].label, value: a.facts[i].value ?? f.value })),
      actions: e.actions.map((x, i) => ({ ...x, label: a.actions[i].label })),
      chapters: e.chapters.map((c, i) => {
        const t = a.chapters[i];
        if (c.image && !t.alt) fail(`chapters[${i}] needs alt (the English chapter has a picture)`);
        if (/[A-Z]/.test(c.when) !== !!t.when) fail(`chapters[${i}]: when in words only where the English one is (${c.when})`);
        return { ...c, whenWords: t.when, title: t.title, text: t.text, alt: t.alt };
      }),
      projects: e.projects.map((p, i) => {
        const t = a.projects[i];
        same(`projects[${i}].facts`, p.facts, t.facts);
        if (p.link && !t.link) fail(`projects[${i}] needs a link label`);
        return {
          ...p,
          status: t.status,
          title: t.title,
          formal: t.formal,
          text: t.text,
          facts: t.facts,
          link: p.link && { ...p.link, label: t.link!.label },
        };
      }),
      gallery: e.gallery.map((g, i) => {
        const t = a.gallery[i];
        if (g.image && !t.alt) fail(`gallery[${i}] needs alt (the English entry has a picture)`);
        return { ...g, alt: t.alt, caption: t.caption };
      }),
    },
  };
}

// A lede may link some of its words, Markdown style: "[hire me](contact)" tunes to a station (by its id),
// "[the study](/papers/x.pdf)" or "[x](https://...)" opens in a new tab, so the radio keeps playing.
const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

/** A lede as plain text and links, in order. */
export function ledeParts(lede: string): { text: string; to?: string }[] {
  const parts: { text: string; to?: string }[] = [];
  let at = 0;
  for (const m of lede.matchAll(LINK)) {
    if (m.index > at) parts.push({ text: lede.slice(at, m.index) });
    parts.push({ text: m[1], to: m[2] });
    at = m.index + m[0].length;
  }
  if (at < lede.length) parts.push({ text: lede.slice(at) });
  return parts;
}

/** A lede without its link marks, for the page's description. */
export const plainLede = (lede: string) => lede.replace(LINK, '$1');

const bandOf = (band: BandId) => BANDS.find((b) => b.id === band)!;
export const bandLabel = (band: BandId, lang: Lang = 'en') => (lang === 'ar' ? bandOf(band).ar : bandOf(band).label);

/** A band name printed on two lines (POETRY over WRITING): the lines, and what is said between them. */
export function bandLines(band: BandId, lang: Lang = 'en') {
  const b = bandOf(band);
  if (!('lines' in b)) return null;
  const [first, second] = b.lines[lang];
  const label = bandLabel(band, lang);
  return { first, between: label.slice(first.length, label.length - second.length), second };
}

/** The station's name where the radio prints it (the dial, the stage head): ELANCER, or إيلانسر in Arabic. */
export const stationLabel = (s: Station) => s.data.name ?? s.data.key;

/** The stations printed on the dial: all but the hidden one (Ahmed, 2026-12-07), which only turning the knob finds. */
export const listed = (stations: Station[]) => stations.filter((s) => !s.data.hidden);

/** First station of a band printed on the dial: where the band key and preset key 1–5 tune. */
export const firstOfBand = (stations: Station[], band: BandId) => listed(stations).find((s) => s.data.band === band);

/** Previous and next station on the dial, wrapping at both ends (seek buttons). Seek passes a hidden station by,
 *  and leaves it for the stations either side. */
export function neighbours(stations: Station[], id: string) {
  const list = stations.filter((s) => s.id === id || !s.data.hidden);
  const i = list.findIndex((s) => s.id === id);
  const n = list.length;
  return { prev: list[(i - 1 + n) % n], next: list[(i + 1) % n] };
}

/** Frequency as the display shows it: "88.7", "100.7". */
export const freqText = (freq: number) => freq.toFixed(1);

/**
 * Readable name for assistive text: "Work, Elancer", "Poetry, Poem III"; in Arabic "شغلي، إيلانسر".
 * LED keys and band labels are capitals; screen readers may spell capitals out.
 */
export function spokenName(s: Station, lang: Lang = 'en') {
  if (lang === 'ar') return `${bandLabel(s.data.band, lang)}، ${stationLabel(s)}`;
  return `${soft(bandLabel(s.data.band))}, ${soft(s.data.key)}`;
}

/** The station's printed name (stationLabel) for assistive text: "Photos", "Poetry & Writing"; Arabic as printed. */
export const spokenLabel = (s: Station, lang: Lang = 'en') => (lang === 'ar' ? stationLabel(s) : soft(stationLabel(s)));

/** Capitals to words a screen reader says: "ELANCER" → "Elancer", "POEM III" → "Poem III", "GITHUB" → "GitHub". */
function soft(text: string) {
  const brands: Record<string, string> = { github: 'GitHub', linkedin: 'LinkedIn' };
  return text
    .toLowerCase()
    .split(' ')
    .map((w) => brands[w] ?? (/^[ivx]+$/.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

/** Document title of a station's page. A station titled with the site's name (ABOUT) goes by its key. */
export function pageTitle(s: Station, lang: Lang = 'en') {
  const ui = strings(lang);
  if (s.id === HOME_ID) return `${ui.siteName} · ${ui.siteTagline}`;
  const short = lang === 'ar' ? stationLabel(s) : s.data.key.charAt(0) + s.data.key.slice(1).toLowerCase();
  const name = s.data.title === ui.siteName ? short : s.data.title;
  return `${name} · ${ui.siteName}`;
}

/**
 * The image the LED wall shows as a billboard while the station is tuned: its logo or `billboard` when it
 * has one, else a case study's image or a gallery's first photo (the reference mock: ELANCER and PHOTOS).
 * Other stations show their band animation.
 */
export function billboardImage(s: Station) {
  if (s.data.scene) return undefined;
  if (s.data.logo) return s.data.logo;
  if (s.data.billboard) return s.data.billboard;
  if (s.data.layout === 'case') return s.data.image;
  if (s.data.layout === 'gallery') return s.data.gallery.find((g) => g.image)?.image;
  return undefined;
}

/** The wall samples billboards at one LED per 8px, so a small copy is plenty even on wide screens. */
const BILLBOARD_WIDTH = 320;

/** The station as the client tuner sees it (embedded in every page). */
export async function stationInfo(s: Station, lang: Lang = 'en'): Promise<StationInfo> {
  const image = billboardImage(s);
  return {
    id: s.id,
    row: bandIndex(s.data.band),
    band: bandLabel(s.data.band, lang),
    label: stationLabel(s),
    key: s.data.key,
    dots: lang === 'ar' ? await lcdDots(stationLabel(s), `station "${s.id}"`) : undefined,
    freq: s.data.freq,
    path: stationPath(s.id, lang),
    title: pageTitle(s, lang),
    name: spokenName(s, lang),
    billboard: image && (await getImage({ src: image, width: BILLBOARD_WIDTH, format: 'webp' })).src,
    logo: s.data.logo ? true : undefined,
    roll: s.data.roll && image ? true : undefined,
    wall: s.data.wall,
    scene: s.data.scene,
    hidden: s.data.hidden || undefined,
    morse: s.data.morse,
  };
}

/** Arabic words in the LCD's dots; the build fails when they are wider than its row. */
async function lcdDots(text: string, what: string) {
  const dots = await arabicDots(text, LCD.rows);
  if (dots.w > LCD.cols) throw new Error(`The LCD's Arabic for ${what}, "${text}", is ${dots.w} dots wide; the row has ${LCD.cols}.`);
  return pack(dots);
}

/** What an Arabic page adds for the LCD and the LED wall: the end of the dial, the volume, and the wall's words. */
export async function pageDots(stations: Station[], lang: Lang): Promise<PageDots | undefined> {
  if (lang !== 'ar') return undefined;
  const ui = strings(lang);
  // The baseline: the row of a tatweel, the line Arabic letters stand on.
  const line = await arabicDots('ـــ', LCD.rows);
  let baseline = 0;
  for (let y = 0; y < line.h; y++) if (line.m.subarray(y * line.w, y * line.w + line.w).some(Boolean)) baseline = y;
  const words = new Set([ui.siteName, ui.powerWall, ...ui.goodbyeWall]);
  for (const s of stations) if (s.data.wall) words.add(s.data.wall);
  const wall: PageDots['wall'] = {};
  for (const text of words) wall[text] = await Promise.all(WALL_ROWS.map((rows) => packedArabic(text, rows)));
  return { end: await lcdDots(ui.endKey, 'the end of the dial'), volume: await lcdDots(ui.volumeLabel, 'the volume'), baseline, wall };
}

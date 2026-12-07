import { getImage } from 'astro:assets';
import { getCollection, type CollectionEntry } from 'astro:content';
import { BANDS, assertSpacing, bandIndex, type BandId, type StationInfo } from './dial';
import { ui } from './ui';

export type Station = CollectionEntry<'stations'>;

/** The station served at "/". */
export const HOME_ID = 'me/about';

export const stationPath = (id: string) => (id === HOME_ID ? '/' : `/${id}/`);

/** The station's link-preview card (src/pages/og/[name].png.ts): /og/work-elancer.png. */
export const cardName = (id: string) => id.replace(/\//g, '-');
export const cardPath = (id: string) => `/og/${cardName(id)}.png`;

/** All stations in dial order (low to high frequency). Fails the build on bad spacing or broken action and link targets. */
export async function getStations(): Promise<Station[]> {
  const stations = assertSpacing(await getCollection('stations'));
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

export const bandLabel = (band: BandId) => BANDS.find((b) => b.id === band)!.label;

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
 * Readable name for assistive text: "Work, Elancer", "Poetry, Poem III".
 * LED keys and band labels are capitals; screen readers may spell capitals out.
 */
export function spokenName(s: Station) {
  const brands: Record<string, string> = { github: 'GitHub', linkedin: 'LinkedIn' };
  const soft = (text: string) =>
    text
      .toLowerCase()
      .split(' ')
      .map((w) => brands[w] ?? (/^[ivx]+$/.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
      .join(' ');
  return `${soft(bandLabel(s.data.band))}, ${soft(s.data.key)}`;
}

/** Document title of a station's page. A station titled with the site's name (ABOUT) goes by its key. */
export function pageTitle(s: Station) {
  if (s.id === HOME_ID) return `${ui.siteName} · ${ui.siteTagline}`;
  const name = s.data.title === ui.siteName ? s.data.key.charAt(0) + s.data.key.slice(1).toLowerCase() : s.data.title;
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
export async function stationInfo(s: Station): Promise<StationInfo> {
  const image = billboardImage(s);
  return {
    id: s.id,
    row: bandIndex(s.data.band),
    key: s.data.key,
    freq: s.data.freq,
    path: stationPath(s.id),
    title: pageTitle(s),
    name: spokenName(s),
    billboard: image && (await getImage({ src: image, width: BILLBOARD_WIDTH, format: 'webp' })).src,
    logo: s.data.logo ? true : undefined,
    roll: s.data.roll && image ? true : undefined,
    wall: s.data.wall,
    scene: s.data.scene,
    hidden: s.data.hidden || undefined,
    morse: s.data.morse,
  };
}

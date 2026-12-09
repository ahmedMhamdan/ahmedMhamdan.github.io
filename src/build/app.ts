// The site as an app on a phone's home screen (2026-12-09): a web app manifest per language and its icons, made
// at build time. The icons are the favicon (public/favicon.svg, the dial's needle) drawn with sharp: as it is for
// browsers, and on a full square for the launchers that cut their own shape (maskable, Apple's touch icon), with
// the needle inside the part every shape keeps. Opened from the home screen, the radio fills the screen
// (display: standalone). No service worker: the site still needs the network, as before.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import type { Lang } from '../lib/i18n';
import { localPath } from '../lib/i18n';
import { strings } from '../lib/ui';

const GROUND = '#121110'; // --ground (src/styles/global.css), also the page's theme-color

/** The icons: their published names, sizes, and whether they fill the square (and how far the art shrinks). */
export const ICONS = {
  'icon-192': { size: 192, full: false },
  'icon-512': { size: 512, full: false },
  'icon-maskable-512': { size: 512, full: true, scale: 0.72 },
  'apple-touch-icon': { size: 180, full: true, scale: 0.86 },
} as const;
export type IconName = keyof typeof ICONS;

const iconPath = (name: IconName) => (name === 'apple-touch-icon' ? '/apple-touch-icon.png' : `/icons/${name}.png`);

const BACKDROP = `<rect width="32" height="32" rx="7" fill="${GROUND}"/>`;

/** The favicon's drawing without its rounded backdrop. */
function art() {
  const svg = readFileSync(join(process.cwd(), 'public/favicon.svg'), 'utf8');
  const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  if (!inner.startsWith(BACKDROP)) throw new Error('public/favicon.svg: expected its backdrop first, ' + BACKDROP);
  return inner.slice(BACKDROP.length);
}

export async function renderIcon(name: IconName): Promise<Buffer> {
  const icon = ICONS[name];
  const s = icon.size;
  const body = icon.full
    ? `<rect width="32" height="32" fill="${GROUND}"/><g transform="translate(16 16) scale(${icon.scale}) translate(-16 -16)">${art()}</g>`
    : BACKDROP + art();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 32 32">${body}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** The manifest of one language: the app opens on that language's home page. */
export function manifest(lang: Lang) {
  const ui = strings(lang);
  const start = localPath('/', lang);
  return {
    name: ui.siteName,
    short_name: ui.siteName,
    description: ui.siteTagline,
    lang,
    dir: lang === 'ar' ? 'rtl' : 'ltr',
    id: start,
    start_url: start,
    scope: '/',
    display: 'standalone',
    background_color: GROUND,
    theme_color: GROUND,
    icons: [
      { src: iconPath('icon-192'), sizes: '192x192', type: 'image/png' },
      { src: iconPath('icon-512'), sizes: '512x512', type: 'image/png' },
      { src: iconPath('icon-maskable-512'), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}

export const manifestPath = (lang: Lang) => localPath('/manifest.webmanifest', lang);

export const manifestResponse = (lang: Lang) =>
  new Response(JSON.stringify(manifest(lang), null, 2), { headers: { 'Content-Type': 'application/manifest+json' } });

export const iconResponse = async (name: IconName) =>
  new Response(new Uint8Array(await renderIcon(name)), { headers: { 'Content-Type': 'image/png' } });

// The sitemap for search engines: every station's page in dial order, in English and in Arabic, each naming the other
// as its alternate (hreflang), then the long reads, in both too (2026-12-08). robots.txt points here.
// The hidden station is left out: it is found by turning the knob (its pages ask not to be indexed).
import type { APIRoute } from 'astro';
import type { Lang } from '../lib/i18n';
import { getReads, readPath } from '../lib/reads';
import { getStations, listed, stationPath } from '../lib/stations';

export const GET: APIRoute = async ({ site }) => {
  const at = (p: string) => new URL(p, site).href;
  const stations = listed(await getStations());
  const alternates = (path: (lang: Lang) => string) =>
    [
      `<xhtml:link rel="alternate" hreflang="en" href="${at(path('en'))}"/>`,
      `<xhtml:link rel="alternate" hreflang="ar" href="${at(path('ar'))}"/>`,
      `<xhtml:link rel="alternate" hreflang="x-default" href="${at(path('en'))}"/>`,
    ].join('');
  const both = (path: (lang: Lang) => string) =>
    (['en', 'ar'] as const).map((lang) => `  <url><loc>${at(path(lang))}</loc>${alternates(path)}</url>`);
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...stations.flatMap((s) => both((lang) => stationPath(s.id, lang))),
    ...(await getReads()).flatMap((r) => both((lang) => readPath(r.id, lang))),
    '</urlset>',
    '',
  ].join('\n');
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};

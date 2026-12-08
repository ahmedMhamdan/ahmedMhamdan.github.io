// The sitemap for search engines: every station's page in dial order, in English and in Arabic, each naming the other
// as its alternate (hreflang), then the long reads (English only). robots.txt points here.
// The hidden station is left out: it is found by turning the knob (its pages ask not to be indexed).
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { getStations, listed, stationPath } from '../lib/stations';

export const GET: APIRoute = async ({ site }) => {
  const at = (p: string) => new URL(p, site).href;
  const stations = listed(await getStations());
  const alternates = (id: string) =>
    [
      `<xhtml:link rel="alternate" hreflang="en" href="${at(stationPath(id, 'en'))}"/>`,
      `<xhtml:link rel="alternate" hreflang="ar" href="${at(stationPath(id, 'ar'))}"/>`,
      `<xhtml:link rel="alternate" hreflang="x-default" href="${at(stationPath(id, 'en'))}"/>`,
    ].join('');
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...stations.flatMap((s) =>
      (['en', 'ar'] as const).map((lang) => `  <url><loc>${at(stationPath(s.id, lang))}</loc>${alternates(s.id)}</url>`),
    ),
    ...(await getCollection('reads')).map((r) => `  <url><loc>${at(`/${r.id}/`)}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n');
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};

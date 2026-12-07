// The sitemap for search engines: every station's page in dial order, then the long reads. robots.txt points here.
// The hidden station is left out: it is found by turning the knob (its page asks not to be indexed).
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { getStations, listed, stationPath } from '../lib/stations';

export const GET: APIRoute = async ({ site }) => {
  const paths = [...listed(await getStations()).map((s) => stationPath(s.id)), ...(await getCollection('reads')).map((r) => `/${r.id}/`)];
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...paths.map((p) => `  <url><loc>${new URL(p, site).href}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n');
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};

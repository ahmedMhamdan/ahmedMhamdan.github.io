// Each page's link-preview card (og:image): /og/me-about.png, /og/work-elancer.png, and for a long read
// /og/read-work-elancer-security.png, made at build time (src/og/card.ts). Base.astro names it in every page.
import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection } from 'astro:content';
import { cardName, getStations, stationPath } from '../../lib/stations';
import { ui } from '../../lib/ui';
import { renderCard, type CardStation } from '../../og/card';

type Props = Omit<CardStation, 'name' | 'role' | 'address'> & { path: string };

export const getStaticPaths = (async () => {
  const stations = await getStations();
  const reads = await getCollection('reads');
  return [
    ...stations.map((s) => ({
      params: { name: cardName(s.id) },
      props: { freq: s.data.freq, key: s.data.key, path: stationPath(s.id) } satisfies Props,
    })),
    ...reads.map((r) => {
      const s = stations.find((st) => st.id === r.data.station);
      return {
        params: { name: cardName(`read/${r.id}`) },
        props: { freq: s?.data.freq, key: s?.data.key ?? r.data.key ?? '', path: `/${r.id}/` } satisfies Props,
      };
    }),
  ];
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props, site }) => {
  const { freq, key, path } = props as Props;
  const url = new URL(path, site);
  const png = await renderCard({
    freq,
    key,
    address: (url.host + url.pathname).replace(/\/$/, ''),
    name: ui.siteName,
    role: ui.siteTagline,
  });
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};

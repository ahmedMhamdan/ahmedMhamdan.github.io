// Each page's link-preview card (og:image): /og/me-about.png, /og/work-elancer.png, an Arabic page's
// /og/ar-work-elancer.png, and for a long read /og/read-work-elancer-security.png (in Arabic
// /og/ar-read-work-elancer-security.png), made at build time (src/og/card.ts). Base.astro names it in every page.
import type { APIRoute, GetStaticPaths } from 'astro';
import { packedArabic } from '../../build/arabic';
import { unpack, type PackedDots } from '../../lib/bits';
import { LCD } from '../../lib/dial';
import type { Lang } from '../../lib/i18n';
import { getReads, readPath } from '../../lib/reads';
import { cardName, getStations, stationInfo, stationPath } from '../../lib/stations';
import { strings } from '../../lib/ui';
import { renderCard, type CardStation } from '../../og/card';

type Props = Omit<CardStation, 'name' | 'role' | 'address' | 'arabic'> & { path: string; lang: Lang; dots?: PackedDots };

export const getStaticPaths = (async () => {
  const stations = await getStations();
  const arabic = await getStations('ar');
  const reads = await getReads();
  const readsAr = await getReads('ar');
  return [
    ...stations.map((s) => ({
      params: { name: cardName(s.id) },
      props: { freq: s.data.freq, key: s.data.key, path: stationPath(s.id), lang: 'en' } satisfies Props,
    })),
    ...(await Promise.all(
      arabic.map(async (s) => ({
        params: { name: cardName(s.id, 'ar') },
        props: { freq: s.data.freq, key: s.data.key, path: stationPath(s.id, 'ar'), lang: 'ar', dots: (await stationInfo(s, 'ar')).dots } satisfies Props,
      })),
    )),
    ...reads.map((r) => {
      const s = stations.find((st) => st.id === r.data.station);
      return {
        params: { name: cardName(`read/${r.id}`) },
        props: { freq: s?.data.freq, key: s?.data.key ?? r.data.key ?? '', path: readPath(r.id), lang: 'en' } satisfies Props,
      };
    }),
    ...(await Promise.all(
      readsAr.map(async (r) => {
        const s = arabic.find((st) => st.id === r.data.station);
        return {
          params: { name: cardName(`read/${r.id}`, 'ar') },
          props: {
            freq: s?.data.freq,
            key: s?.data.key ?? r.data.key ?? '',
            path: readPath(r.id, 'ar'),
            lang: 'ar',
            dots: s ? (await stationInfo(s, 'ar')).dots : await packedArabic(r.data.name ?? '', LCD.rows),
          } satisfies Props,
        };
      }),
    )),
  ];
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props, site }) => {
  const { freq, key, path, lang, dots } = props as Props;
  const ui = strings(lang);
  const url = new URL(path, site);
  const png = await renderCard({
    freq,
    key,
    address: (url.host + url.pathname).replace(/\/$/, ''),
    name: ui.siteName,
    role: ui.siteTagline,
    arabic: dots && { dots: unpack(dots), cols: LCD.cols, rows: LCD.rows },
  });
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};

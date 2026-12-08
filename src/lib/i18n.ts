// The site's two languages (Ahmed, 2026-12-07): English at /, Arabic at /ar/, right to left. Each station has a
// page in both, at the same address after the language's prefix: /work/elancer/ and /ar/work/elancer/. The long
// reads too, since 2026-12-08: /manual/ and /ar/manual/ (src/lib/reads.ts).

export const LANGS = ['en', 'ar'] as const;
export type Lang = (typeof LANGS)[number];

/** The page's language from its address: /ar/ and everything under it is Arabic. */
export const langOf = (url: URL | string): Lang => {
  const path = typeof url === 'string' ? url : url.pathname;
  return path === '/ar' || path.startsWith('/ar/') ? 'ar' : 'en';
};

export const dirOf = (lang: Lang) => (lang === 'ar' ? 'rtl' : 'ltr');

/** A path of the site in a language: "/work/elancer/" is "/ar/work/elancer/" in Arabic, "/" is "/ar/". */
export const localPath = (path: string, lang: Lang) => (lang === 'ar' ? `/ar${path}` : path);

/** The same page in English: "/ar/work/elancer/" is "/work/elancer/". */
export const englishPath = (path: string) => (langOf(path) === 'ar' ? path.slice(3) || '/' : path);

/** Each language's key on the radio (Radio.astro), and the name its link speaks: the key's own letters first, so a
    visitor who speaks "EN" to their device finds it (WCAG 2.5.3), then the language's name, in itself. */
export const LANG_KEY: Record<Lang, string> = { en: 'EN', ar: 'ع' };
export const LANG_LABEL: Record<Lang, string> = { en: 'EN, English', ar: 'ع، العربية' };

/** Open Graph's locale for each language. */
export const LOCALE: Record<Lang, string> = { en: 'en_US', ar: 'ar_AR' };

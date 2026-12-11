// The page's language (src/lib/i18n.ts), read from <html lang>: the client scripts' interface strings come from
// here, so an Arabic page's radio speaks Arabic. Both tables ship in the one script (a few KB).
import type { Lang } from '../lib/i18n';
import { UI } from '../lib/ui';

export let lang: Lang = document.documentElement.lang === 'ar' ? 'ar' : 'en';
export let ui = UI[lang];

export function setLanguage(next: Lang) {
  lang = next;
  ui = UI[next];
}

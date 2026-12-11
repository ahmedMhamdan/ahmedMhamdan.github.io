// The language switch keeps the moment (Ahmed, 2026-12-07). The radio's EN and ع keys (Radio.astro) open the same
// station in the other language, which is another page; to feel like the same radio, the press leaves a note in
// sessionStorage and the page it opens reads it: that page comes on already tuned (main.ts), the song plays on from
// where it was (player.ts), and the browser cross-fades the two pages (Base.astro, @view-transition). The note
// lasts one page load, and only a few seconds: a reload, or the back button later, opens the page as usual.
const KEY = 'radio-carry';
const FRESH_MS = 10_000;

/** The song a switch carries: which, where in it, and whether it was playing. */
export interface Song {
  song: number;
  time: number;
  playing: boolean;
  fx: boolean;
}

interface Carry {
  at: number;
  song?: Song;
}

let song: () => Song | undefined = () => undefined;
/** The player says what it is playing, for a switch to carry (only a page with music has a player). */
export const playing = (fn: () => Song | undefined) => {
  song = fn;
};

/** Leaving for the other language: note the moment. */
export function leave() {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), song: song() } satisfies Carry));
  } catch {
    // Storage blocked: the other page opens as usual.
  }
}

/** The note a language switch left for this page, if it is fresh; read once. */
export const carried: Carry | null = (() => {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    const c = raw ? (JSON.parse(raw) as Carry) : null;
    return c && typeof c.at === 'number' && Date.now() - c.at < FRESH_MS ? c : null;
  } catch {
    return null;
  }
})();

/** Switch only the translated controls and content. The media element and Web Audio graph stay live. */
export function onSwitch(apply: (page: Document) => void) {
  let pending: AbortController | undefined;
  async function visit(url: URL, push: boolean) {
    pending?.abort();
    const request = pending = new AbortController();
    const from = location.href;
    try {
      const res = await fetch(url, { signal: request.signal });
      if (!res.ok) throw new Error('Station unavailable');
      const page = new DOMParser().parseFromString(await res.text(), 'text/html');
      if (!page.querySelector('#radio-data')) throw new Error('Missing station');
      const swap = () => {
        if (request.signal.aborted || location.href !== from) return;
        if (push) history.pushState(null, '', url);
        apply(page);
      };
      if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches)
        await document.startViewTransition(swap).updateCallbackDone;
      else swap();
    } catch {
      if (request.signal.aborted || (location.href !== from && location.href !== url.href)) return;
      leave();
      if (location.href === url.href) location.reload();
      else location.assign(url);
    }
  }
  document.addEventListener('click', (e) => {
    const key = (e.target as Element)?.closest<HTMLAnchorElement>('a[data-lang-switch]');
    if (!key || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    void visit(new URL(key.href), true);
  });
  addEventListener('popstate', () => {
    pending?.abort();
    const url = new URL(location.href);
    if ((url.pathname.startsWith('/ar/') ? 'ar' : 'en') !== document.documentElement.lang) void visit(url, false);
  });
}

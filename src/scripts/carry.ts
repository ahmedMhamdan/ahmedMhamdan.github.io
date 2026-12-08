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

/** A plain press on a language key (not one that opens a new tab or window). */
export function onSwitch() {
  for (const key of document.querySelectorAll<HTMLAnchorElement>('[data-lang-switch]'))
    key.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      leave();
    });
}

// The dial window and the keys around it: the needle, ticks and station marks on the SVG scale (and the
// arrow at the end of the dial), the lit band row, the pressed preset key, the locked station mark, and the
// seek links. The band row lights up as a whole (WORK's two lines together); the ticks and the needle's solid
// part light up on the line under the needle.
// The scale stays the SVG rendered with the page (src/lib/scale.ts); the script only moves it.
// Phones (2026-12-09): once per browser, after the radio has tuned in, the needle glides a little way along its line
// and back, twice, so a visitor sees that the dial moves (a phone's radio has no knob). Only the needle moves: the
// station stays tuned. Not with reduced motion, and never for a visitor who has already dragged the dial.
import { LINES, lineOf, type StationInfo } from '../lib/dial';
import { MARK_LOCK, MARK_OFF, MARK_ON, TICK_OFF, TICK_ON, needlePaths, needleX } from '../lib/scale';
import { nextStation, prevStation } from '../lib/tuning';
import { ui } from './lang';
import { need, type RadioState } from './state';

/** The phone layouts: the same media queries as Radio.astro and dock.ts. */
const PHONE = '(max-width: 699px), (orientation: landscape) and (max-height: 520px) and (pointer: coarse)';
const HINT_KEY = 'radio-dial-hint'; // localStorage: the needle has shown that the dial moves
const HINT_AFTER_MS = 1400; // after the lock, once the panel has come in
const HINT_MS = 1600; // two glides out and back
const HINT_REACH = 0.08; // of its line

const hinted = () => {
  try {
    return localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return true; // without storage it would play on every page: never
  }
};
const remember = () => {
  try {
    localStorage.setItem(HINT_KEY, '1');
  } catch {
    // storage blocked
  }
};

export function createDial(radio: HTMLElement, s: RadioState, wake: () => void) {
  const rows = [...radio.querySelectorAll<HTMLElement>('.row')];
  const keys = [...radio.querySelectorAll<HTMLElement>('.pk')];
  const ticks = [...radio.querySelectorAll<SVGPathElement>('[data-ticks]')];
  const byId = <T extends Element>(selector: string, attr: string) =>
    new Map([...radio.querySelectorAll<T>(selector)].map((el) => [el.getAttribute(attr), el]));
  const marks = byId<SVGRectElement>('[data-mark]', 'data-mark');
  const links = byId<HTMLAnchorElement>('[data-station]', 'data-station');
  const needle = need<SVGGElement>(radio, '[data-needle]');
  const arrow = need<SVGPathElement>(radio, '[data-end]');
  const [needleOut, needleIn] = [...needle.children];
  const needles = LINES.map((_, i) => needlePaths(i));
  // The radio's seek links and the docked LCD's (phones).
  const seeks = (dir: string) => [...document.querySelectorAll<HTMLAnchorElement>(`a[data-seek="${dir}"]`)];
  const seekPrev = seeks('prev');
  const seekNext = seeks('next');

  let row = -1;
  let line = -1;
  let x = NaN;
  let locked: StationInfo | null | undefined;
  let end: boolean | undefined;
  let current: StationInfo | undefined;

  // ---- the needle's hint (phones) ----
  const root = document.documentElement;
  let hint = matchMedia(PHONE).matches && !s.reduceMotion && !hinted();
  let hintFor = -1; // the lock (s.lockAt) the hint waits on
  let hintReady = false;
  let hintAt = -1; // when it began, or -1
  let hintTimer = 0;
  const stopHint = () => {
    hint = false;
    hintAt = -1;
    clearTimeout(hintTimer);
    remember();
  };
  /** The needle's offset in MHz now (0 when there is no hint), and whether it is still moving. */
  function hintOffset(now: number): number {
    if (!hint) return 0;
    if (s.dragging || s.reduceMotion) {
      stopHint();
      return 0;
    }
    const settled = !!s.locked && s.f === s.target && root.dataset.power === 'on' && !('hello' in root.dataset);
    if (hintAt < 0) {
      if (!settled) {
        hintReady = false;
        return 0;
      }
      if (hintFor !== s.lockAt) {
        // A new lock: wait until the panel has come in.
        hintFor = s.lockAt;
        hintReady = false;
        clearTimeout(hintTimer);
        hintTimer = window.setTimeout(() => {
          hintReady = true;
          wake();
        }, HINT_AFTER_MS);
        return 0;
      }
      // Only where it is seen: the dial on screen, the page in front.
      if (!hintReady || document.hidden || scrollY > 40) return 0;
      hintAt = now;
      remember();
    }
    const u = (now - hintAt) / HINT_MS;
    if (u >= 1 || !settled) {
      hint = false;
      hintAt = -1;
      return 0;
    }
    const { lo, hi } = LINES[lineOf(s.f)];
    // Towards the middle of the line, so the needle never leaves it.
    const dir = (s.f - lo) / (hi - lo) < 0.6 ? 1 : -1;
    return dir * HINT_REACH * (hi - lo) * Math.sin(2 * Math.PI * u) ** 2;
  }

  return function render(_dt: number, now: number): boolean {
    const rowChanged = s.row !== row;
    if (rowChanged) {
      row = s.row;
      rows.forEach((el, i) => el.classList.toggle('on', i === row));
      keys.forEach((el, i) => el.classList.toggle('on', i === row));
    }
    if (s.line !== line) {
      line = s.line;
      ticks.forEach((el, i) => (el.style.fill = i === line ? TICK_ON : TICK_OFF));
      needleOut.setAttribute('d', needles[line].outRow);
      needleIn.setAttribute('d', needles[line].inRow);
    }

    const off = hintOffset(now);
    const nx = needleX(s.f + off);
    if (nx !== x) {
      x = nx;
      needle.setAttribute('transform', `translate(${nx} 0)`);
    }

    if (rowChanged || s.end !== end) {
      end = s.end;
      arrow.style.fill = end ? MARK_LOCK : MARK_ON;
      arrow.classList.toggle('tuned', end);
    }

    if (rowChanged || s.locked !== locked) {
      locked = s.locked;
      for (const st of s.stations) {
        const on = st === locked;
        const mark = marks.get(st.id);
        if (mark) mark.style.fill = on ? MARK_LOCK : st.row === row ? MARK_ON : MARK_OFF;
        links.get(st.id)?.classList.toggle('lock', on);
      }
    }

    // The page the address bar shows: current mark, and seek links relative to it (for middle-click and labels).
    if (s.current !== current) {
      current = s.current;
      links.forEach((el, id) => (id === current!.id ? el.setAttribute('aria-current', 'page') : el.removeAttribute('aria-current')));
      const prev = prevStation(s.stations, current.freq);
      const next = nextStation(s.stations, current.freq);
      for (const a of seekPrev) {
        a.href = prev.path;
        a.setAttribute('aria-label', `${ui.previousStation}: ${prev.name}`);
      }
      for (const a of seekNext) {
        a.href = next.path;
        a.setAttribute('aria-label', `${ui.nextStation}: ${next.name}`);
      }
    }
    return hintAt >= 0;
  };
}

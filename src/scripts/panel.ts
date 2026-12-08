// The content panel (FR-06) and the page around it (FR-05).
// On lock: the station's panel swaps in from its <template>, its rows slide in one after another, its
// [data-decode] text resolves out of random characters and its images resolve from big pixels. Between
// stations: static over the panel, then the idle panel. At the end of the dial, past the last station: the
// goodbye's words, clear of static. When the dial settles: URL, title and announcement.
// Power-on (main.ts): the panel's rows stay hidden (global.css) until the first lock, then glitch in, and
// the kicker and the heading decode too. After the power button's hello (2026-12-04) the panel waits until
// the eyes have gone, then its rows slide in, smoothly, while the plate fades in (Program.astro).
// The hidden station's panel (2026-12-07): its line comes through letter by letter, in step with the wall's lamp
// and the speaker (src/lib/morse.ts, counted from the lock); with reduced motion it stands whole.
// Reduced motion: the panel swaps at once, with no slide, decode, pixel resolve or moving static.
import type { StationInfo } from '../lib/dial';
import { englishPath, localPath } from '../lib/i18n';
import { MORSE, morseAt, timeline, type Timeline } from '../lib/morse';
import { rgbOf } from '../lib/sound';
import { normalizePath } from '../lib/tuning';
import { lang, ui } from './lang';
import { need, type RadioState } from './state';

const IDLE = 'idle';
const END = 'end';
const DECODE_MS = 600;
// The decode's random characters, in the page's script: Arabic resolves out of Arabic letters.
const GLYPHS = lang === 'ar' ? 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي' : 'abcdefghijklmnopqrstuvwxyz0123456789';
const RESOLVE_STEPS = [40, 26, 16, 10, 6, 3]; // block sizes in px, 95 ms apart
const RESOLVE_MS = 95;
const MAX_ROW = 8; // rows after this one come in together

interface Decode {
  el: Element;
  text: string;
  t0: number;
}

/** The hidden station's line in the panel: its cells (one per character, spaces left out) and its marks, in the
 *  timeline's order, and what they show now. */
interface MorsePanel {
  id: string;
  tl: Timeline;
  cells: Map<number, HTMLElement>;
  marks: HTMLElement[];
  decoded: number;
  sent: number;
  key: number;
  /** The words under the line while they are sealed (2026-12-08), or null once open. */
  secret: HTMLElement | null;
}

export function createPanel(program: HTMLElement, s: RadioState) {
  const view = need(program, '.view');
  const canvas = need<HTMLCanvasElement>(program, 'canvas.static');
  const status = need(document, '[data-tuner-status]');
  const hint = need(program, '[data-hint]');
  // The same station in the other language (the radio's language key, and the footer on a phone on its side):
  // it follows the dial.
  const others = [...document.querySelectorAll<HTMLAnchorElement>('[data-lang-switch]')];

  // The keyboard shortcuts and dragging the dial work now, so the footer can mention them
  // (global.css shows the words for the input at hand).
  const variant = (className: string, words: { strong: string; rest: string }) => {
    const span = document.createElement('span');
    const strong = document.createElement('b');
    span.className = className;
    strong.textContent = words.strong;
    span.append(strong, words.rest);
    return span;
  };
  hint.replaceChildren(variant('for-keys', ui.hintLive), variant('for-touch', ui.hintTouch));

  const templates = new Map<string, HTMLTemplateElement>();
  for (const t of program.querySelectorAll<HTMLTemplateElement>('template[data-panel]')) templates.set(t.dataset.panel!, t);
  // The panel the page arrived with becomes a template too, before anything decodes it.
  const first = document.createElement('template');
  first.content.append(...[...view.childNodes].map((n) => n.cloneNode(true)));
  templates.set(s.current.id, first);

  // Powering on, the page's own panel waits for the lock like any other (shown is nothing yet).
  const root = document.documentElement;
  let shown = s.booting ? '' : s.current.id;
  if (!s.booting) root.dataset.tuned = '';
  let current: StationInfo = s.current;
  let end = false;
  let decodes: Decode[] = [];
  let morse: MorsePanel | null = null;
  // The hidden station's secret opens once a visit: after that it stands open whenever the station comes back.
  let opened = false;
  let opacity = 0;
  const ctx = canvas.getContext('2d');
  const noise = ctx?.createImageData(canvas.width, canvas.height);
  // Known from scroll events, so a swap never has to read layout mid-frame.
  let scrolled = false;
  view.addEventListener('scroll', () => (scrolled = view.scrollTop > 0), { passive: true });

  function show(id: string, now: number, animate: boolean) {
    const t = templates.get(id);
    if (!t) return;
    const first = !shown;
    shown = id;
    const hadFocus = view.contains(document.activeElement) && document.activeElement !== view;
    if (scrolled) view.scrollTop = 0;
    scrolled = false;
    view.replaceChildren(t.content.cloneNode(true));
    // Focus was on something that just left (a panel button): keep it in the panel.
    if (hadFocus) view.focus({ preventScroll: true });
    root.dataset.tuned = '';
    view.classList.toggle('in', animate);
    // The glitch on a power-up; after the hello, the gentler slide of every other swap.
    view.classList.toggle('boot', animate && first && !Number.isFinite(s.helloAt));
    decodes = [];
    morse = null;
    if (animate) startMorse(id, now);
    view.querySelectorAll<HTMLImageElement>('.pic img').forEach(pending);
    if (!animate) return view.removeAttribute('aria-busy');
    rows(view);
    view.querySelectorAll<HTMLImageElement>('.pic img').forEach(resolve);
    // Text only: an element with elements inside (a heading with its tag) would lose them.
    decodes = [...view.querySelectorAll(first ? '[data-decode], .k, h1' : '[data-decode]')]
      .filter((el) => !el.childElementCount)
      .map((el) => ({ el, text: el.textContent ?? '', t0: now }));
    if (decodes.length) view.setAttribute('aria-busy', 'true');
  }

  /** The hidden station's line starts dark and comes through as it is sent, from the lock (it stands lit without
   *  the script and with reduced motion). */
  function startMorse(id: string, now: number) {
    const st = s.stations.find((x) => x.id === id);
    const line = st?.morse ? view.querySelector<HTMLElement>('[data-morse]') : null;
    if (!st?.morse || !line) return;
    const secret = opened ? null : view.querySelector<HTMLElement>('[data-secret]');
    secret?.classList.add('sealed');
    morse = {
      id,
      tl: timeline(st.morse),
      cells: new Map([...line.querySelectorAll<HTMLElement>('[data-c]')].map((el) => [Number(el.dataset.c), el])),
      marks: [...line.querySelectorAll<HTMLElement>('.code i')],
      decoded: -1,
      sent: -1,
      key: -2,
      secret,
    };
    sendMorse(now);
  }

  /** The line has come through once: the secret's bars lift and its words decode out of static. */
  function openSecret(now: number, animate: boolean) {
    const el = morse?.secret;
    if (!el || !morse) return;
    morse.secret = null;
    opened = true;
    el.classList.remove('sealed');
    if (!animate) return;
    const words = [...el.querySelectorAll(':is(.lede, .txt p)')].filter((w) => !w.childElementCount);
    decodes.push(...words.map((w) => ({ el: w, text: w.textContent ?? '', t0: now })));
    if (decodes.length) view.setAttribute('aria-busy', 'true');
  }

  /** The hidden station's cells and marks at this moment of its line (only what changed). */
  function sendMorse(now: number) {
    if (!morse) return;
    const m = morseAt(morse.tl, Math.max(0, now - s.lockAt) / MORSE.unitMs);
    const sent = m.pass > 0 ? morse.marks.length : morse.tl.marks.filter((k) => k.at + k.len <= m.u).length;
    if (m.decoded !== morse.decoded) {
      morse.decoded = m.decoded;
      morse.cells.forEach((el, i) => el.classList.toggle('on', i < m.decoded));
    }
    if (sent !== morse.sent) {
      morse.sent = sent;
      morse.marks.forEach((el, i) => el.classList.toggle('sent', i < sent));
    }
    if (m.mark !== morse.key) {
      morse.marks[morse.key]?.classList.remove('key');
      morse.marks[m.mark]?.classList.add('key');
      morse.key = m.mark;
    }
    if (morse.secret && m.decoded >= morse.tl.text.length) openSecret(now, true);
  }

  function decode(now: number) {
    decodes = decodes.filter((d) => {
      const k = Math.min(1, (now - d.t0) / DECODE_MS);
      const n = Math.floor(d.text.length * k);
      d.el.textContent = d.text.slice(0, n) + d.text.slice(n).replace(/\S/g, () => GLYPHS[(Math.random() * GLYPHS.length) | 0]);
      return k < 1;
    });
    if (!decodes.length) view.removeAttribute('aria-busy');
  }

  // Static is a window into a pool of random reddish specks, two screens long. Each frame shows the
  // pool from a random offset and renews a slice of it: random enough to the eye, and a copy instead
  // of 50,000 Math.random() calls a frame.
  const pixels = canvas.width * canvas.height;
  const out = noise && new Uint32Array(noise.data.buffer);
  let pool: Uint32Array | undefined;
  let renew = 0;
  let tint = '';
  let speck = speckOf(s.lit);

  function drawStatic() {
    if (!ctx || !noise || !out) return;
    if (tint !== s.lit) {
      // A new song's colour: the specks take it from the next pool on.
      tint = s.lit;
      speck = speckOf(tint);
      pool = undefined;
    }
    if (!pool) {
      pool = new Uint32Array(pixels * 2);
      for (let i = 0; i < pool.length; i++) pool[i] = speck();
    }
    for (let i = 0; i < pixels / 8; i++) {
      pool[renew] = speck();
      renew = (renew + 1) % pool.length;
    }
    const at = (Math.random() * pixels) | 0;
    out.set(pool.subarray(at, at + pixels));
    ctx.putImageData(noise, 0, 0);
  }

  return function render(_dt: number, now: number): boolean {
    const animate = !s.reduceMotion;
    if (s.locked) {
      // Not while the wall says hello: the panel comes in once the eyes have gone (main.ts).
      if (shown !== s.locked.id && !('hello' in root.dataset)) show(s.locked.id, now, animate);
    } else if (s.end) {
      if (shown !== END) show(END, now, animate);
    } else if (s.strength < 0.15 && shown !== IDLE && !s.booting) show(IDLE, now, false);
    if (decodes.length) decode(now);
    // The line goes on while the dial stays locked on its station, and starts again on the next lock. With reduced
    // motion it stands whole.
    if (morse && (s.locked?.id !== morse.id || !animate)) {
      if (!animate) {
        openSecret(now, false);
        morse.cells.forEach((el) => el.classList.add('on'));
        morse.marks.forEach((el) => {
          el.classList.remove('key');
          el.classList.add('sent');
        });
      }
      morse = null;
    }
    if (!morse && animate && s.locked?.morse && shown === s.locked.id && now - s.lockAt < 1000) startMorse(shown, now);
    if (morse) sendMorse(now);

    // Static: reddish noise, stronger the weaker the signal; still with reduced motion.
    const op = s.locked || s.end ? 0 : Math.min(0.9, (1 - s.strength) * 0.95);
    const changed = op !== opacity;
    if (changed) canvas.style.opacity = (opacity = op).toFixed(2);
    if (op > 0.02 && (animate || changed)) drawStatic();

    // At the end of the dial: say goodbye once (the knob, when it has focus, says it in its value text).
    if (s.end !== end) {
      end = s.end;
      root.toggleAttribute('data-at-end', end);
      if (end && !document.activeElement?.matches('[data-knob]')) status.textContent = `${ui.endOfDial}. ${ui.goodbye}`;
    }

    if (s.current !== current) {
      current = s.current;
      if (normalizePath(location.pathname) !== current.path) history.pushState({ station: current.id }, '', current.path);
      for (const other of others) other.href = lang === 'ar' ? englishPath(current.path) : localPath(current.path, 'ar');
      document.title = current.title;
      // The tuning knob, when it has focus, already speaks the station in its value text: say it once.
      status.textContent = document.activeElement?.matches('[data-knob]') ? '' : `${ui.tunedTo} ${current.name}`;
    }

    return decodes.length > 0 || (animate && op > 0.02) || !!morse;
  };
}

/** Static pixels in the LED colour, paled a little (the radio's red gives the original reddish specks), as
 * packed RGBA (little-endian, as in every browser); opaque half the time. */
function speckOf(hex: string): () => number {
  const [r, g, b] = rgbOf(hex).map((c) => 0.7 * (c / 255) + 0.3);
  return () => {
    if (Math.random() < 0.5) return 0;
    const v = Math.random() * 255;
    return ((255 << 24) | ((v * b) << 16) | ((v * g) << 8) | (v * r)) >>> 0;
  };
}

/**
 * Numbers the panel's rows for their entrance (panel.css): --i, their order, and --d, the side alternate
 * rows tear to. The layout's wrappers (the columns) are opened; their children are the rows.
 */
function rows(view: HTMLElement) {
  let i = 0;
  const visit = (parent: Element) => {
    for (const el of parent.children) {
      if (!(el instanceof HTMLElement)) continue;
      if (el.matches('.about, .case, .list-panel, .words')) {
        visit(el);
        continue;
      }
      el.classList.add('rise');
      el.style.setProperty('--i', String(Math.min(i, MAX_ROW)));
      el.style.setProperty('--d', i % 2 ? '-1' : '1');
      i++;
    }
  };
  visit(view);
}

/** A picture still on its way (2026-12-08): its frame shows unlit LEDs, breathing (panel.css), until it loads. */
function pending(img: HTMLImageElement) {
  const frame = img.parentElement;
  if (!frame || (img.complete && img.naturalWidth)) return;
  frame.dataset.loading = '';
  const off = () => delete frame.dataset.loading;
  img.addEventListener('load', off, { once: true });
  img.addEventListener('error', off, { once: true });
}

/**
 * Pixel resolve: the new image appears in big blocks that sharpen to the real picture. The picture is decoded
 * once, at the finest step's size (off the main thread where the browser can), and every step scales that
 * copy: drawing the full picture at each step decoded it again each time on the main thread, which stalled
 * tuning on slow machines (2026-12-05). The picture itself stays hidden until the first blocks are drawn.
 */
function resolve(img: HTMLImageElement) {
  const frame = img.parentElement;
  if (!frame) return;
  const c = document.createElement('canvas');
  c.className = 'res';
  c.setAttribute('aria-hidden', 'true');
  frame.append(c);
  img.style.opacity = '0';
  const shown = () => {
    img.style.opacity = '';
  };
  const done = () => {
    shown();
    c.remove();
  };
  const go = async () => {
    const w = frame.clientWidth;
    const h = frame.clientHeight;
    const x = c.getContext('2d');
    const small = document.createElement('canvas');
    const sx = small.getContext('2d');
    if (!x || !sx || !w || !h) return done();
    const finest = RESOLVE_STEPS[RESOLVE_STEPS.length - 1];
    const pic = await decodeSmall(img, Math.ceil(w / finest), Math.ceil(h / finest));
    if (!c.isConnected) return done();
    c.width = w;
    c.height = h;
    x.imageSmoothingEnabled = false;
    let i = 0;
    const step = () => {
      const b = RESOLVE_STEPS[i];
      small.width = Math.max(1, Math.ceil(w / b));
      small.height = Math.max(1, Math.ceil(h / b));
      cover(sx, pic, small.width, small.height);
      x.clearRect(0, 0, w, h);
      x.drawImage(small, 0, 0, w, h);
      shown();
      if (++i < RESOLVE_STEPS.length) return setTimeout(step, RESOLVE_MS);
      setTimeout(() => {
        c.remove();
        if (typeof ImageBitmap !== 'undefined' && pic.src instanceof ImageBitmap) pic.src.close();
      }, RESOLVE_MS);
    };
    step();
  };
  // Measure on the next frame, once the browser has laid the new panel out anyway.
  if (img.complete && img.naturalWidth) requestAnimationFrame(go);
  else {
    img.addEventListener('load', go, { once: true });
    img.addEventListener('error', done, { once: true });
  }
}

interface SmallPic {
  src: CanvasImageSource;
  w: number;
  h: number;
}

/** The whole picture at the size that covers w×h, decoded once: from its (cached) file off the main thread
 *  where the browser can, otherwise drawn once from the <img>. */
async function decodeSmall(img: HTMLImageElement, w: number, h: number): Promise<SmallPic> {
  const r = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const pw = Math.max(1, Math.round(img.naturalWidth * r));
  const ph = Math.max(1, Math.round(img.naturalHeight * r));
  try {
    const file = await (await fetch(img.currentSrc || img.src, { cache: 'force-cache' })).blob();
    const src = await createImageBitmap(file, { resizeWidth: pw, resizeHeight: ph, resizeQuality: 'medium' });
    return { src, w: pw, h: ph };
  } catch {
    const c = document.createElement('canvas');
    c.width = pw;
    c.height = ph;
    c.getContext('2d')?.drawImage(img, 0, 0, pw, ph);
    return { src: c, w: pw, h: ph };
  }
}

/** Draw a picture to fill w×h, cropped like object-fit: cover. */
function cover(ctx: CanvasRenderingContext2D, pic: SmallPic, w: number, h: number) {
  const r = Math.max(w / pic.w, h / pic.h);
  const iw = pic.w * r;
  const ih = pic.h * r;
  ctx.drawImage(pic.src, (w - iw) / 2, (h - ih) / 2, iw, ih);
}

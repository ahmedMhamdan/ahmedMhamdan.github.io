// Photos open large (Ahmed, 2026-11-28). A press on a photo in the panel lifts it out of its frame and
// zooms it to fill the screen, uncropping as it grows, and its caption fades in under it. ← →, a swipe or
// the buttons go through the panel's photos; Esc, the close button or a press beside the photo closes it,
// and it shrinks back into its frame. Reduced motion: it opens and closes at once. The dialog is modal,
// so the radio's keys rest while it is open. Built on the first press; without this script the photos
// stay as they are in the panel.
import { ui } from './lang';
import type { RadioState } from './state';

const OPEN_MS = 420;
const CLOSE_MS = 300;
const STEP_MS = 260;
const FADE_MS = 220; // the backdrop, caption and buttons
const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)'; // --ease-out
const EASE_BACK = 'cubic-bezier(0.4, 0, 0.2, 1)';
const SWIPE_PX = 48;
const TAP_PX = 8;
const FRAME_RADIUS = 4; // the panel's photo frames (panel.css, .pic)
const ICONS = { prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18' };

interface Photo {
  el: HTMLButtonElement;
  src: string;
  w: number;
  h: number;
  caption: string;
  alt: string;
  /** The small copy the panel already shows, behind the large one until that arrives. */
  thumb: string;
}

const SVG = 'http://www.w3.org/2000/svg';
function iconButton(cls: string, label: string, d: string) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `lb-btn ${cls}`;
  b.setAttribute('aria-label', label);
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', d);
  svg.append(path);
  b.append(svg);
  return b;
}

/** Where the large photo starts (or ends) so that it covers the frame at `from`, cropped to it. */
function inFrame(from: DOMRect, to: DOMRect): Keyframe {
  const k = Math.max(from.width / to.width, from.height / to.height);
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const ix = Math.max(0, (to.width - from.width / k) / 2);
  const iy = Math.max(0, (to.height - from.height / k) / 2);
  return {
    transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${k.toFixed(4)})`,
    clipPath: `inset(${iy.toFixed(1)}px ${ix.toFixed(1)}px round ${(FRAME_RADIUS / k).toFixed(2)}px)`,
  };
}
const OPEN: Keyframe = { transform: 'none', clipPath: 'inset(0px 0px round 0px)' };

const onScreen = (r: DOMRect) => r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;

export function createPhotos(program: HTMLElement, s: RadioState, signal: AbortSignal) {
  let photos: Photo[] = [];
  let at = 0;
  let box: ReturnType<typeof build> | null = null;
  let opening: Animation[] = [];
  let closing = false;

  program.addEventListener('click', (e) => {
    const el = (e.target as Element | null)?.closest<HTMLButtonElement>('.view [data-zoom]');
    const view = el?.closest('.view');
    if (!el || !view) return;
    photos = [...view.querySelectorAll<HTMLButtonElement>('[data-zoom]')].map((b) => {
      const img = b.querySelector('img');
      return {
        el: b,
        src: b.dataset.zoom ?? '',
        w: Number(b.dataset.w) || 4,
        h: Number(b.dataset.h) || 5,
        caption: b.dataset.caption ?? '',
        alt: img?.alt ?? '',
        thumb: img?.currentSrc || img?.src || '',
      };
    });
    open(photos.findIndex((p) => p.el === el));
  });

  function build() {
    const dialog = document.createElement('dialog');
    dialog.className = 'lb';
    const bg = document.createElement('div');
    bg.className = 'lb-bg';
    const fig = document.createElement('figure');
    fig.className = 'lb-fig';
    const img = document.createElement('img');
    img.className = 'lb-img';
    img.decoding = 'async';
    const cap = document.createElement('figcaption');
    cap.className = 'lb-cap';
    const text = document.createElement('span');
    text.className = 'lb-t';
    text.id = 'lb-caption';
    const count = document.createElement('span');
    count.className = 'lb-n';
    cap.append(text, count);
    cap.setAttribute('aria-live', 'polite');
    fig.append(img, cap);
    const close = iconButton('lb-close', ui.closePhoto, ICONS.close);
    const prev = iconButton('lb-prev', ui.previousPhoto, ICONS.prev);
    const next = iconButton('lb-next', ui.nextPhoto, ICONS.next);
    dialog.append(bg, fig, close, prev, next);
    dialog.setAttribute('aria-labelledby', text.id);
    document.body.append(dialog);
    signal.addEventListener('abort', () => dialog.remove());

    close.addEventListener('click', shut);
    prev.addEventListener('click', () => go(-1));
    next.addEventListener('click', () => go(1));
    // Esc: close with the animation (a browser may insist on closing at once; 'close' tidies up then).
    dialog.addEventListener('cancel', (e) => {
      if (!e.cancelable) return;
      e.preventDefault();
      shut();
    });
    dialog.addEventListener('close', tidy);
    // The radio's keys (1–5, ← →) rest while a photo is open; ← → go through the photos instead.
    dialog.addEventListener('keydown', (e) => {
      e.stopPropagation();
      const back = document.dir === 'rtl' ? 1 : -1;
      if (e.key === 'ArrowLeft') go(back);
      else if (e.key === 'ArrowRight') go(-back);
      else return;
      e.preventDefault();
    });
    // A swipe across goes to the next or previous photo; a tap beside the photo closes it.
    let down: { x: number; y: number; id: number } | null = null;
    dialog.addEventListener('pointerdown', (e) => {
      if (e.isPrimary && e.button === 0) down = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    dialog.addEventListener('pointercancel', () => (down = null));
    dialog.addEventListener('pointerup', (e) => {
      if (!down || e.pointerId !== down.id) return;
      const dx = e.clientX - down.x;
      const dy = e.clientY - down.y;
      down = null;
      if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) go((dx < 0 ? 1 : -1) * (document.dir === 'rtl' ? -1 : 1));
      else if (Math.abs(dx) < TAP_PX && Math.abs(dy) < TAP_PX && e.target === bg) shut();
    });
    addEventListener('resize', () => dialog.open && fit(photos[at]), { signal });
    return { dialog, bg, img, cap, text, count, close, prev, next };
  }

  /** The photo's size on screen: as large as fits beside the buttons and above the caption. */
  function fit(p: Photo) {
    const { img } = box!;
    const phone = innerWidth < 700;
    const maxW = innerWidth - (phone ? 0 : 2 * 88);
    const maxH = innerHeight - (phone ? 64 + 112 : 40 + 84);
    const k = Math.min(maxW / p.w, maxH / p.h, 1);
    img.style.width = `${Math.round(p.w * k)}px`;
    img.style.height = `${Math.round(p.h * k)}px`;
    box!.cap.style.maxWidth = `${Math.max(280, Math.round(p.w * k))}px`;
  }

  /** Photo i in the dialog, its frame in the panel emptied. */
  function show(i: number) {
    const { img, text, count, prev, next } = box!;
    at = i;
    const p = photos[i];
    img.style.backgroundImage = p.thumb ? `url(${JSON.stringify(p.thumb)})` : '';
    img.src = p.src;
    img.alt = p.alt;
    text.textContent = p.caption;
    count.textContent = photos.length > 1 ? `${i + 1} ${ui.photoOf} ${photos.length}` : '';
    prev.hidden = next.hidden = photos.length < 2;
    photos.forEach((q, j) => q.el.classList.toggle('out', j === i));
    fit(p);
    // The neighbours load while this one is looked at.
    for (const d of [1, -1]) if (photos.length > 1) new Image().src = photos[(i + d + photos.length) % photos.length].src;
  }

  function open(i: number) {
    if (i < 0) return;
    box ??= build();
    const { dialog, bg, img, cap, close, prev, next } = box;
    if (dialog.open) return;
    closing = false;
    const from = photos[i].el.getBoundingClientRect();
    show(i);
    document.documentElement.classList.add('lb-open');
    dialog.showModal();
    if (s.reduceMotion) return;
    const to = img.getBoundingClientRect();
    opening = [
      img.animate([inFrame(from, to), OPEN], { duration: OPEN_MS, easing: EASE_OUT }),
      bg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing: 'ease-out' }),
      ...[cap, close, prev, next].map((el) =>
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, delay: OPEN_MS * 0.45, easing: 'ease-out', fill: 'backwards' }),
      ),
    ];
  }

  function go(d: number) {
    if (!box || photos.length < 2 || closing) return;
    opening.forEach((a) => a.finish());
    opening = [];
    show((at + d + photos.length) % photos.length);
    if (s.reduceMotion) return;
    const dir = d * (document.dir === 'rtl' ? -1 : 1);
    box.img.animate([{ opacity: 0, transform: `translateX(${dir * 36}px)` }, { opacity: 1, transform: 'none' }], {
      duration: STEP_MS,
      easing: EASE_OUT,
    });
  }

  /** Close: the photo shrinks back into its frame (or fades, if the frame is gone or out of sight). */
  function shut() {
    if (!box || closing || !box.dialog.open) return;
    const { dialog, bg, img, cap, close, prev, next } = box;
    closing = true;
    // The frame gets its photo back in the same frame as the dialog goes.
    const done = () => {
      photos.forEach((p) => p.el.classList.remove('out'));
      if (dialog.open) dialog.close();
    };
    if (s.reduceMotion) return done();
    // Still opening: run the same motion backwards from where it is.
    if (opening.some((a) => a.playState === 'running')) {
      opening.forEach((a) => a.reverse());
      opening[0].finished.then(done, done);
      return;
    }
    const frame = photos[at].el;
    const from = frame.isConnected ? frame.getBoundingClientRect() : null;
    const to = img.getBoundingClientRect();
    for (const el of [cap, close, prev, next]) el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' });
    bg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: CLOSE_MS, easing: 'ease-in', fill: 'forwards' });
    const motion =
      from && onScreen(from)
        ? img.animate([OPEN, inFrame(from, to)], { duration: CLOSE_MS, easing: EASE_BACK, fill: 'forwards' })
        : img.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(0.96)' }], { duration: 200, easing: 'ease-in', fill: 'forwards' });
    motion.finished.then(done, done);
  }

  /** After the dialog closes, however it closed: the frame gets its photo back and keeps the focus. */
  function tidy() {
    if (!box) return;
    const { dialog } = box;
    for (const el of dialog.querySelectorAll('*')) el.getAnimations().forEach((a) => a.cancel());
    opening = [];
    closing = false;
    document.documentElement.classList.remove('lb-open');
    const frame = photos[at]?.el;
    photos.forEach((p) => p.el.classList.remove('out'));
    if (frame?.isConnected) frame.focus({ preventScroll: true });
  }
}

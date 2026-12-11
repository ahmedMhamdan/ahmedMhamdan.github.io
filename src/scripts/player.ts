// The "What I listen to" player (FR-08) and the volume on the radio. It exists only when
// src/data/tracks.ts lists a song. With several songs it is a playlist: previous, next, the list above the
// player, and the next song starts when one ends (after the last, the first).
// The first page of a visit waits, switched off, for its power button (main.ts; Ahmed, 2026-12-02): that
// press starts the first song, by mouse, finger or key, as the radio comes on. On a later page it tries to
// start the first song as the page opens, silent at first (Ahmed, 2026-11-28). Most browsers refuse until
// the visitor has clicked or tapped, and then the music starts on the first click or tap anywhere on the
// page. A key press alone never starts it (it would talk over a screen reader), a press on
// the player itself is left to that button, and once the visitor pauses, nothing starts by itself again in
// this session. The first song of a visit comes up from silence over 4 s while the volume ring fills; a
// pause eases out and a resume eases in.
// The song's position (Ahmed, 2026-12-03): the song's name and time open a popover with the song in words, its
// elapsed time, a row of LEDs lit up to where it is and its length; dragging along the LEDs (or the arrow,
// Page and Home/End keys on them) moves through the song.
// The volume: the speaker's centre cap is its knob (turn it anywhere on the speaker), the ring of LEDs on
// the rim shows the level and pulses with the music, and the LCD shows the number while it turns. Phones,
// which have no speaker, get a row of LEDs in the song list. It starts at 40% and is remembered across
// visits.
// Each song turns the site its colour (--lit and --ground on <html>, and the wall through the state); a
// pause keeps it, the next song changes it. The first song to play turns DIAL FX on, unless the visitor
// already set it. The marquee advances one cell every 240 ms while the music plays (still with reduced
// motion).
// A language switch (carry.ts) carries the song over: the page it opens plays the same song on from the same
// second, fading up in half a second, where the browser allows sound before a click (most do after a click on
// the site); otherwise the first click or tap plays it on from there.
import { FADE, SOUND, VOLUME_SWEEP, clamp01, introShown, marqueeCells, timeCells, volumeAngle, volumeLit } from '../lib/sound';
import { ui } from './lang';
import type { Sound } from './audio';
import { carried, playing, type Song } from './carry';
import { rotary } from './rotary';
import { need, type RadioState } from './state';

const PLAY = 'M7 4v16l13-8z';
const PAUSE = 'M6 4h4v16H6zM14 4h4v16h-4z';
const VOLUME_KEY = 'radio-volume'; // localStorage: kept across visits
const PAUSED_KEY = 'radio-paused'; // sessionStorage: this visit only
const RESTART_AFTER = 3; // s: "previous" further into a song than this starts it again
const BEAT_DIM = 0.45; // while the music plays the lit dots rest this much dimmer and flash up on its peaks,
const BEAT_MS = 250; // easing into and out of that over about this long
const WHEEL_PER_PX = 0.0005; // volume per pixel of wheel: 5% a notch
const DOT_R = '2.6';
const TIP_R = '3.3'; // the last lit dot, a little larger

type Store = 'localStorage' | 'sessionStorage';
const recall = (store: Store, key: string) => {
  try {
    return window[store].getItem(key);
  } catch {
    return null;
  }
};
const remember = (store: Store, key: string, value: string | null) => {
  try {
    if (value === null) window[store].removeItem(key);
    else window[store].setItem(key, value);
  } catch {
    // Storage blocked: nothing is remembered.
  }
};

export function createPlayer(
  player: HTMLElement,
  radio: HTMLElement,
  s: RadioState,
  sound: Sound,
  wake: () => void,
  waiting = false,
) {
  const a = s.audio;
  const media = need<HTMLAudioElement>(player, 'audio');
  // Keep the playing element connected even as the translated radio and player controls move.
  document.body.append(media);
  const play = need<HTMLButtonElement>(player, '[data-play]');
  const icon = need<SVGPathElement>(play, 'path');
  const fx = need<HTMLButtonElement>(player, '[data-fx]');
  const marquee = need(player, '[data-marquee]');
  const time = need(player, '[data-time]');
  const nowText = need(player, '[data-now]');
  const list = need(player, '[data-list]');
  const songs = [...list.querySelectorAll<HTMLButtonElement>('[data-track]')];
  const listButton = player.querySelector<HTMLButtonElement>('[data-list-button]');
  const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const speaker = need(radio, '[data-speaker]');
  const cap = need(speaker, '.cap .grip');
  const ring = need<SVGGElement>(speaker, '[data-ring]');
  const ringDots = [...ring.querySelectorAll<SVGCircleElement>('circle')];
  // Phones: the volume as a row of LEDs at the top of the song list.
  const row = player.querySelector<HTMLElement>('[data-pvol]');
  const rowTrack = row?.querySelector<HTMLElement>('[data-pvol-dots]');
  const rowDots = rowTrack ? [...rowTrack.querySelectorAll<HTMLElement>('i')] : [];
  const rowValue = row?.querySelector<HTMLElement>('[data-pvol-value]');

  let index = 0;
  let chosen = -1; // the song the <audio> has loaded and whose colours the site wears
  let title = songs[0]?.dataset.marquee ?? '';
  let loaded = false; // the music has started in this visit
  let fxChosen = false;
  let step = 0;
  let stepAt = 0;
  let shownTime = '';
  let introAt = -Infinity; // performance.now() when the first song began to fade in
  let stopping = 0; // a pause waiting for its fade-out (timer id)
  let shown = NaN; // the volume the knob and the dots show
  let shownLit = -1;
  let beat = 0; // 0..1: how much the dots follow the music
  let dim = NaN;

  // ---- volume: the speaker (and the phone's row) becomes a slider ----
  const sliders = row ? [speaker, row] : [speaker];
  const nudge = (d: number) => setVolume(Math.round((a.volume + d) * 100) / 100);
  for (const el of sliders) {
    el.removeAttribute('aria-hidden');
    el.setAttribute('role', 'slider');
    el.setAttribute('aria-label', ui.volume);
    el.setAttribute('aria-valuemin', '0');
    el.setAttribute('aria-valuemax', '100');
    el.tabIndex = 0;
    el.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') nudge(0.05);
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') nudge(-0.05);
      else if (e.key === 'PageUp') nudge(0.1);
      else if (e.key === 'PageDown') nudge(-0.1);
      else if (e.key === 'Home') setVolume(0);
      else if (e.key === 'End') setVolume(1);
      else return;
      e.preventDefault(); // also keeps the arrows from seeking stations
    });
  }

  function setVolume(v: number, byHand = true) {
    a.volume = clamp01(v);
    const pct = String(Math.round(a.volume * 100));
    for (const el of sliders) {
      el.setAttribute('aria-valuenow', pct);
      el.setAttribute('aria-valuetext', `${pct}%`);
    }
    if (byHand) {
      remember('localStorage', VOLUME_KEY, String(a.volume));
      a.volumeAt = performance.now();
      // A hand on the volume ends the fade-in: what it sets is what plays.
      if (introAt > -Infinity) {
        introAt = -Infinity;
        if (!stopping) sound.fade(1, FADE.takeMs);
      }
    }
    // The knob and the dots follow the hand in the same frame (the fade-in fills them in render).
    if (introAt === -Infinity || s.reduceMotion) draw(a.volume);
    wake();
  }
  const saved = parseFloat(recall('localStorage', VOLUME_KEY) ?? '');
  setVolume(Number.isFinite(saved) ? saved : a.volume, false);

  // Turned by hand anywhere on the speaker, around its centre, or with the wheel over it.
  rotary(speaker, { turn: (rad) => setVolume(a.volume + rad / VOLUME_SWEEP) });
  speaker.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      setVolume(a.volume - px * WHEEL_PER_PX);
    },
    { passive: false },
  );
  // The phone's row: the level follows the finger along the dots (first dot silent, last full).
  if (rowTrack && rowDots.length > 1) {
    const along = (e: PointerEvent) => {
      const f = rowDots[0].getBoundingClientRect();
      const l = rowDots[rowDots.length - 1].getBoundingClientRect();
      const x0 = f.left + f.width / 2;
      const x1 = l.left + l.width / 2;
      if (x1 !== x0) setVolume(Math.round(clamp01((e.clientX - x0) / (x1 - x0)) * 100) / 100);
    };
    rowTrack.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      rowTrack.setPointerCapture(e.pointerId);
      along(e);
    });
    rowTrack.addEventListener('pointermove', (e) => {
      if (rowTrack.hasPointerCapture(e.pointerId)) along(e);
    });
  }

  /** The knob, the ring and the phone's row at volume v. */
  function draw(v: number) {
    shown = v;
    cap.style.transform = `rotate(${volumeAngle(v).toFixed(1)}deg)`;
    const n = volumeLit(v);
    if (n !== shownLit) {
      shownLit = n;
      ringDots.forEach((d, i) => {
        d.setAttribute('visibility', i < n ? 'visible' : 'hidden');
        d.setAttribute('r', i === n - 1 ? TIP_R : DOT_R);
      });
    }
    const m = volumeLit(v, rowDots.length);
    rowDots.forEach((d, i) => d.classList.toggle('on', i < m));
    if (rowValue) rowValue.textContent = String(Math.round(v * 100)).padStart(3, '!');
  }

  // ---- DIAL FX ----
  function setFx(on: boolean) {
    a.fx = on;
    fx.setAttribute('aria-pressed', String(on));
    sound.sync();
    wake();
  }
  fx.addEventListener('click', () => {
    fxChosen = true;
    sound.start();
    setFx(!a.fx);
  });

  // ---- songs: choosing one loads it and gives the site its colours ----
  function select(i: number, load = true) {
    index = chosen = (i + songs.length) % songs.length;
    const song = songs[index];
    if (load) media.src = song.dataset.src ?? '';
    title = song.dataset.marquee ?? '';
    step = 0;
    marquee.textContent = marqueeCells(title, 0);
    nowText.textContent = `${ui.track}: ${song.dataset.name ?? ''}`;
    time.textContent = shownTime = timeCells(0);
    songs.forEach((el, j) => (j === index ? el.setAttribute('aria-current', 'true') : el.removeAttribute('aria-current')));
    paint(song.dataset.lit ?? s.lit, song.dataset.ground ?? '');
  }

  function paint(lit: string, ground: string) {
    const root = document.documentElement.style;
    root.setProperty('--lit', lit);
    if (ground) root.setProperty('--ground', ground);
    if (themeColor && ground) themeColor.content = ground;
    s.lit = lit;
    wake();
  }

  const cancelStop = () => {
    clearTimeout(stopping);
    stopping = 0;
  };

  /** Play song i: the first of the visit fades in from silence, a resume eases in. */
  function playSong(i: number, auto = false) {
    sound.start();
    const first = !loaded;
    if (first && !fxChosen) setFx(true);
    loaded = true;
    if ((i + songs.length) % songs.length !== chosen) select(i);
    remember('sessionStorage', PAUSED_KEY, null);
    if (first && a.ready) {
      introAt = performance.now();
      sound.fade(1, FADE.introMs, true);
    } else if (media.paused || stopping) sound.fade(1, FADE.resumeMs);
    cancelStop();
    media.volume = 1;
    media.play().catch(() => {
      // The browser refused (no gesture after all): wait for the next one, which starts it afresh.
      if (!auto) return;
      if (first) {
        loaded = false;
        introAt = -Infinity;
      }
      arm(true);
    });
    showState();
  }

  /** Pause after a short fade-out (at once without Web Audio). */
  function pause() {
    remember('sessionStorage', PAUSED_KEY, '1');
    introAt = -Infinity;
    if (stopping) return;
    if (!a.ready || media.paused) return media.pause();
    sound.fade(0, FADE.pauseMs);
    stopping = window.setTimeout(() => {
      stopping = 0;
      media.pause();
    }, FADE.pauseMs);
    showState();
  }

  play.addEventListener('click', () => {
    arm(false);
    if (!loaded || media.paused || stopping) playSong(index);
    else pause();
  });
  player.querySelector('[data-next]')?.addEventListener('click', () => playSong(index + 1));
  player.querySelector('[data-prev]')?.addEventListener('click', () => {
    if (loaded && media.currentTime > RESTART_AFTER) {
      media.currentTime = 0;
      if (media.paused || stopping) playSong(index);
    } else playSong(index - 1);
  });

  // ---- the list: a popover above the player (a sheet above the phone's bar) ----
  const native = typeof list.showPopover === 'function';
  function place(el: HTMLElement = list) {
    const r = player.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const st = el.style;
    st.bottom = `${Math.round(innerHeight - r.top + 8)}px`;
    st.maxHeight = `${Math.max(160, Math.round(r.top - 16))}px`;
    if (r.width >= vw - 1) {
      st.left = st.right = '8px';
      st.width = 'auto';
    } else if (document.dir === 'rtl') {
      st.left = `${Math.round(r.left)}px`;
      st.right = 'auto';
    } else {
      st.right = `${Math.round(vw - r.right)}px`;
      st.left = 'auto';
    }
  }
  const closeList = () => {
    if (native) list.hidePopover();
    else if (!list.hidden) {
      list.hidden = true;
      listButton?.setAttribute('aria-expanded', 'false');
    }
  };
  if (native) list.addEventListener('beforetoggle', (e) => (e as ToggleEvent).newState === 'open' && place(list));
  else if (listButton) {
    // No popover support: the button shows and hides the list itself.
    list.hidden = true;
    listButton.setAttribute('aria-expanded', 'false');
    listButton.setAttribute('aria-controls', list.id);
    listButton.addEventListener('click', () => {
      place(list);
      list.hidden = !list.hidden;
      listButton.setAttribute('aria-expanded', String(!list.hidden));
    });
    list.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      closeList();
      listButton.focus();
    });
  }
  songs.forEach((el, i) =>
    el.addEventListener('click', () => {
      playSong(i);
      closeList();
    }),
  );

  // ---- the song's position: a popover of LEDs from the song's name and time ----
  const seek = player.querySelector<HTMLElement>('[data-seek]');
  const seekDots = seek ? [...seek.querySelectorAll<HTMLElement>('[data-seek-dots] i')] : [];
  const seekRow = seek?.querySelector<HTMLElement>('[data-seek-dots]');
  const seekNow = seek?.querySelector<HTMLElement>('[data-seek-now]');
  const seekTotal = seek?.querySelector<HTMLElement>('[data-seek-total]');
  const seekName = seek?.querySelector<HTMLElement>('[data-seek-name]');
  function showPosition() {
    if (!seek || !seekRow) return;
    const d = Number.isFinite(media.duration) ? media.duration : 0;
    const t = media.currentTime || 0;
    const n = d ? Math.round((t / d) * (seekDots.length - 1)) : -1;
    seekDots.forEach((el, i) => {
      el.classList.toggle('on', i <= n);
      el.classList.toggle('head', i === n);
    });
    if (seekNow) seekNow.textContent = timeCells(t);
    if (seekTotal) seekTotal.textContent = timeCells(d);
    if (seekName) seekName.textContent = songs[index]?.dataset.name ?? '';
    seekRow.setAttribute('aria-valuemax', String(Math.round(d)));
    seekRow.setAttribute('aria-valuenow', String(Math.round(t)));
    seekRow.setAttribute('aria-valuetext', `${timeCells(t).replace('!', '')} ${ui.positionOf} ${timeCells(d).replace('!', '')}`);
  }
  const seekTo = (t: number) => {
    if (!Number.isFinite(media.duration)) return;
    media.currentTime = Math.max(0, Math.min(media.duration - 0.25, t));
    showPosition();
  };
  if (seek && seekRow) {
    seek.addEventListener('beforetoggle', (e) => {
      if ((e as ToggleEvent).newState !== 'open') return;
      place(seek);
      showPosition();
    });
    const along = (e: PointerEvent) => {
      const f = seekDots[0].getBoundingClientRect();
      const l = seekDots[seekDots.length - 1].getBoundingClientRect();
      const x0 = f.left + f.width / 2;
      const x1 = l.left + l.width / 2;
      if (x1 !== x0) seekTo(clamp01((e.clientX - x0) / (x1 - x0)) * media.duration);
    };
    seekRow.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      seekRow.setPointerCapture(e.pointerId);
      along(e);
    });
    seekRow.addEventListener('pointermove', (e) => {
      if (seekRow.hasPointerCapture(e.pointerId)) along(e);
    });
    seekRow.addEventListener('keydown', (e) => {
      const t = media.currentTime;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') seekTo(t + 5);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') seekTo(t - 5);
      else if (e.key === 'PageUp') seekTo(t + 30);
      else if (e.key === 'PageDown') seekTo(t - 30);
      else if (e.key === 'Home') seekTo(0);
      else if (e.key === 'End') seekTo(media.duration);
      else return;
      e.preventDefault();
    });
    media.addEventListener('loadedmetadata', showPosition);
  }

  // ---- state from the media element ----
  function showState() {
    a.playing = !media.paused && !media.ended;
    // The button turns to play as soon as a pause is pressed, while the music fades out.
    const on = a.playing && !stopping;
    icon.setAttribute('d', on ? PAUSE : PLAY);
    play.setAttribute('aria-label', on ? ui.pause : ui.play);
    sound.sync();
    wake();
  }
  for (const type of ['play', 'pause']) media.addEventListener(type, showState);
  // When a song ends the next one plays: the visitor started the music, so this is not autoplay.
  media.addEventListener('ended', () => (songs.length > 1 ? playSong(index + 1) : showState()));
  // A song that cannot load stops the player instead of leaving it "playing" silence.
  media.addEventListener('error', () => {
    cancelStop();
    if (!media.paused) media.pause();
    showState();
  });
  media.addEventListener('timeupdate', () => {
    const t = timeCells(media.currentTime);
    if (t !== shownTime) time.textContent = shownTime = t;
    if (seek?.matches(':popover-open')) showPosition();
  });

  // ---- the first click or tap anywhere starts the music ----
  // Browsers count a mouse press, or a finger or pen lifted after a tap (not a scroll), as the gesture.
  function onGesture(e: PointerEvent) {
    if ((e.pointerType === 'mouse') !== (e.type === 'pointerdown')) return;
    arm(false);
    if (a.playing || (e.target as Element | null)?.closest?.('[data-player]')) return;
    playSong(index, true);
  }
  function arm(on: boolean) {
    for (const type of ['pointerdown', 'pointerup'] as const)
      if (on) addEventListener(type, onGesture, true);
      else removeEventListener(type, onGesture, true);
  }

  // ---- on opening the page: the first song, if the browser allows it before any click or tap ----
  async function open() {
    arm(true); // whatever happens here, the first click or tap can still start it
    const policy = (navigator as Navigator & { getAutoplayPolicy?(type: string): string }).getAutoplayPolicy?.('mediaelement');
    if (policy !== undefined && policy !== 'allowed') return;
    media.src = songs[index]?.dataset.src ?? '';
    media.volume = 0; // silent until the fade takes over
    try {
      await media.play();
    } catch {
      // Refused, as on most first visits: the element goes back to holding nothing until the music starts.
      if (!loaded) {
        media.removeAttribute('src');
        media.volume = 1;
      }
      return;
    }
    if (loaded) return; // a click or tap got there first
    sound.start();
    if (!(await sound.running()) || loaded) {
      // The music may play but Web Audio may not yet: wait for the click or tap after all.
      if (!loaded) {
        media.pause();
        media.currentTime = 0;
        media.volume = 1;
        arm(true);
      }
      return;
    }
    arm(false);
    select(index, false);
    playSong(index);
  }
  // ---- after a language switch: the song it carried, from where it was ----
  async function resume(c: Song) {
    fxChosen = true;
    setFx(c.fx);
    select(c.song);
    const at = () => {
      if (Math.abs((media.currentTime || 0) - c.time) > 0.5) media.currentTime = c.time;
    };
    at();
    media.addEventListener('loadedmetadata', at, { once: true });
    if (!c.playing) {
      // Paused there: it stays paused, ready to play on from that second.
      if (recall('sessionStorage', PAUSED_KEY) !== '1') arm(true);
      return;
    }
    arm(true); // if the browser refuses, the first click or tap plays it on from here
    const policy = (navigator as Navigator & { getAutoplayPolicy?(type: string): string }).getAutoplayPolicy?.('mediaelement');
    if (policy !== undefined && policy !== 'allowed') return;
    media.volume = 0;
    try {
      await media.play();
    } catch {
      media.volume = 1;
      return;
    }
    if (loaded) return;
    sound.start();
    if (!(await sound.running()) || loaded) {
      if (!loaded) {
        media.pause();
        media.volume = 1;
      }
      return;
    }
    arm(false);
    loaded = true;
    sound.fade(1, FADE.resumeMs, true);
    playSong(index);
  }

  // What a language switch carries away (carry.ts): the song, once one has been chosen.
  playing(() => (chosen < 0 ? undefined : { song: index, time: media.currentTime || 0, playing: !media.paused && !stopping, fx: a.fx }));

  // The power button (main.ts): its press is the gesture, so its click starts the song even from a key.
  // Nothing is tried before it; a press elsewhere on the page starts the music as on any first click.
  if (waiting) {
    arm(true);
    document.querySelector('[data-power-button]')?.addEventListener('click', () => {
      arm(false);
      if (!loaded) playSong(index);
    });
  } else if (carried?.song) void resume(carried.song);
  else if (recall('sessionStorage', PAUSED_KEY) !== '1') void open();

  player.hidden = false;

  function localize() {
    player.setAttribute('aria-label', ui.listen);
    play.setAttribute('aria-label', a.playing && !stopping ? ui.pause : ui.play);
    for (const el of sliders) el.setAttribute('aria-label', ui.volume);
    need(player, '.pcap > span').textContent = ui.listen;
    fx.lastChild!.textContent = ui.dialFx;
    nowText.textContent = `${ui.track}: ${songs[index]?.dataset.name ?? ''}`;
    for (const selector of ['[data-seek-button]', '[data-seek-dots]'])
      player.querySelector(selector)?.setAttribute('aria-label', ui.position);
    if (row) need(row, '.pvl').textContent = ui.volumeLabel;
    need(list, '.phead').textContent = ui.playlist;
    need(list, 'ol').setAttribute('aria-label', ui.playlist);
    listButton?.setAttribute('aria-label', ui.playlist);
    const prev = player.querySelector('[data-prev]');
    const next = player.querySelector('[data-next]');
    if (prev && next) {
      prev.setAttribute('aria-label', ui.previousSong);
      next.setAttribute('aria-label', ui.nextSong);
      if (document.dir === 'rtl') prev.before(next);
      else next.before(prev);
    }
  }

  function render(dt: number, now: number): boolean {
    if (a.playing && !s.reduceMotion && now - stepAt >= SOUND.marqueeMs) {
      stepAt = now;
      marquee.textContent = marqueeCells(title, ++step);
    }

    // The knob and the dots show the set volume; while the first song fades in they fill up to it
    // (with reduced motion they show it at once; the sound still fades in).
    const fill = introShown(now - introAt);
    if (fill >= 1) introAt = -Infinity;
    const p = s.reduceMotion ? 1 : fill;
    const v = a.volume * p;
    if (v !== shown) draw(v);

    // The lit dots follow the music (not with reduced motion): dimmer at rest, full on its peaks.
    const want = a.playing && !stopping && !s.reduceMotion ? 1 : 0;
    beat += (want - beat) * (1 - Math.exp(-dt / BEAT_MS));
    if (Math.abs(want - beat) < 0.01) beat = want;
    const o = 1 - BEAT_DIM * beat * (1 - a.level);
    if (o === 1 ? dim !== 1 : Math.abs(o - dim) > 0.004) ring.style.opacity = (dim = o) === 1 ? '' : o.toFixed(3);

    // The audio keeps the loop running while the music plays.
    return p < 1 || beat !== want;
  }
  return { render, localize };
}

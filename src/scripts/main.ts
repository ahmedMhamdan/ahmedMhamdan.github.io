// Tuner entry: one state object and one requestAnimationFrame loop that sleeps whenever nothing
// changes and while the tab is hidden (QR-04). The music keeps playing in a hidden tab; only the
// pictures stop. Without this script every page still works: the
// dial marks are plain links and each station is a real page.
// Power on: a page opens with the radio off (global.css); after POWER_MS it switches on below the page's
// station and tunes in to it, static and all, and on the lock the panel's rows glitch in (panel.ts). The
// first page of a visit gets the full power-up (Ahmed, 2026-11-30): a segment test (every LCD segment lit
// for TEST_MS), the dial's backlight warming up (global.css) and the wall opening from a line (wall.ts).
// A press or a key meanwhile goes straight to the station. Not with reduced motion, nor where CSS cannot
// tell that scripts run (then there is no "off" to start from).
import { LO, type StationInfo } from '../lib/dial';
import { createAudio } from './audio';
import { createDial } from './dial';
import { createDock } from './dock';
import { createPanel } from './panel';
import { createPhotos } from './photos';
import { createPlayer } from './player';
import { createReadouts } from './readouts';
import { createState, need } from './state';
import { createTuner } from './tuner';
import { createWall } from './wall';

const POWER_MS = 450;
const TEST_MS = 220; // the segment test
const BOOT_MHZ = 0.5; // how far below its station the dial wakes up
const FULL_MHZ = 1.2; // the same on the full power-up (never past half-way to the station below)
const FONT_WAIT_MS = 1500; // the LCD's segments are a web font: the power-up waits for it, up to this long
const SKIP_UNTIL_MS = 3000; // a press or a key skips the power-up until then
const SEEN_KEY = 'radio-on'; // sessionStorage: the full power-up has played in this visit

/** The first page of this visit (and remember that it was). Without storage, every page is a first. */
function firstOfVisit() {
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return false;
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    // storage blocked: the full power-up every time
  }
  return true;
}

interface RadioData {
  current: string;
  stations: StationInfo[];
}

function start() {
  const data: RadioData = JSON.parse(need(document, '#radio-data').textContent ?? '');
  const radio = need(document, '[data-radio]');
  const program = need(document, '.program');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const s = createState(data.stations, data.current, motion.matches);
  const root = document.documentElement;
  const boot = !s.reduceMotion && matchMedia('(scripting: enabled)').matches;
  const full = boot && firstOfVisit();
  if (boot) {
    // Below the station, but nearer to it than to the station under it, so it is the one that comes in.
    const home = s.current.freq;
    const under = s.stations.filter((st) => st.freq < home).at(-1);
    const reach = full ? FULL_MHZ : BOOT_MHZ;
    s.f = s.target = home - Math.min(reach, home - LO, under ? (home - under.freq) / 2 - 0.05 : reach);
    s.booting = true;
    if (full) root.dataset.boot = 'full';
  }

  let raf = 0;
  let last = 0;
  const schedule = () => {
    if (!raf && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const wake = () => {
    if (!raf) last = performance.now();
    schedule();
  };

  const step = createTuner(radio, s, wake);
  // Sound and the player exist only when the page has a player (a track in src/data/tracks.ts).
  // The audio renders first: the cone and the wall read the music it measures.
  const player = program.querySelector<HTMLElement>('[data-player]');
  const sound = player ? createAudio(need(player, 'audio'), s) : null;
  const renders: ((dt: number, now: number) => boolean)[] = [
    ...(sound ? [sound.render] : []),
    createDial(radio, s),
    createReadouts(radio, program, s),
    createPanel(program, s),
    createDock(radio, program, s),
    createWall(program, s, wake),
    ...(player && sound ? [createPlayer(player, radio, s, sound, wake)] : []),
  ];

  // Photos open large on a press (no frames of their own: the browser animates them).
  createPhotos(program, s);

  function frame(now: number) {
    raf = 0;
    const dt = Math.min(50, Math.max(0, now - last));
    last = now;
    let busy = step(dt, now);
    for (const render of renders) busy = render(dt, now) || busy;
    if (busy) schedule();
  }

  motion.addEventListener('change', () => {
    s.reduceMotion = motion.matches;
    wake();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return wake();
    cancelAnimationFrame(raf);
    raf = 0;
  });
  // First frame right away, even in a background tab, so the slider has its value from the start.
  last = performance.now();
  frame(last);

  if (!boot) root.dataset.power = 'on';
  else {
    let timer = 0;
    const on = (skipped: boolean) => {
      clearTimeout(timer);
      if (root.dataset.power === 'on') return;
      root.dataset.power = 'on';
      if (full && !skipped) s.wakeAt = performance.now();
      // Tune in, unless the visitor already took the dial.
      if (s.booting) {
        s.target = s.current.freq;
        s.lastMove = performance.now();
      }
      wake();
    };
    // Counted from when the LCD's font is there, so the segment test is seen on a slow connection too.
    const font = new Promise((r) => window.setTimeout(r, FONT_WAIT_MS));
    void Promise.race([document.fonts.ready, font]).then(() => {
      if (root.dataset.power === 'on') return;
      timer = window.setTimeout(() => {
        if (!full) return on(false);
        root.dataset.power = 'test';
        timer = window.setTimeout(() => on(false), TEST_MS);
      }, POWER_MS);
    });
    // A press or a key: on at once, and at the station (unless that press took the dial elsewhere).
    const skip = () => {
      done();
      on(true);
      if (s.booting) s.f = s.target = s.current.freq;
      wake();
    };
    const done = () => {
      removeEventListener('pointerdown', skip, true);
      removeEventListener('keydown', skip, true);
    };
    addEventListener('pointerdown', skip, true);
    addEventListener('keydown', skip, true);
    setTimeout(done, SKIP_UNTIL_MS);
  }
}

start();

// The radio's sound (FR-09): the music plays through the radio, with static, a heterodyne whistle and a
// lock click that follow the signal. Graph and numbers: docs/design/direction.md, "Sound".
//   <audio> → MediaElementSource → highpass → lowpass → music gain → fade → analyser (fft 256) → volume → output
//   white noise (2 s loop) → bandpass 2200 Hz, Q 0.5 → noise gain → volume
//   sine oscillator (whistle) → whistle gain → volume
//   sine oscillator (the hidden station's Morse, 2026-12-07) → beep gain → volume
// On the hidden station the music drops back and the speaker beeps its line (src/lib/morse.ts, counted from the
// lock like the wall and the panel). The beeps are scheduled on the audio clock a moment ahead, frame by frame,
// so they stop on their own when the frames do (a hidden tab), and only while the radio's sound is on.
// Nothing exists before the music first plays (player.ts: on opening the page where the browser allows
// it, otherwise on the first click or tap) or DIAL FX is pressed. Every change glides (setTargetAtTime) so
// the filters never click, and a parameter is sent only when its target moves, so a radio at rest costs
// nothing. The fade is scheduled on the audio clock, so it runs on in a hidden tab. The context sleeps
// while there is neither music nor DIAL FX.
import { MORSE, timeline, type Timeline } from '../lib/morse';
import { SOUND, fadeLevel, movingFrom, soundTargets, type Fade, type SoundTargets } from '../lib/sound';
import { FRAME_MS } from '../lib/tuning';
import type { RadioState } from './state';

type Key = keyof SoundTargets | 'volume';

/** Glide time constants in seconds (the mock's). */
const GLIDE: Record<Key, number> = {
  noise: 0.04,
  whistleHz: 0.03,
  whistle: 0.05,
  highpass: 0.06,
  lowpass: 0.06,
  music: 0.08,
  volume: 0.05,
};
const SPEED_KEEP = 0.85; // per 60 Hz frame: dial speed smoothing (mock)
const CONE_FALL = 0.85; // per 60 Hz frame: the cone falls back after a peak

const INTRO_STEPS = 8; // straight segments that draw the fade-in's p² curve
const BEEP_GAIN = 0.16; // the Morse tone, before the volume
const BEEP_EDGE = 0.004; // s: the tone's attack and release (no clicks)
const BEEP_AHEAD_MS = 250; // the beeps are scheduled this far ahead of the audio clock
const MORSE_MUSIC = 0.18; // the music's level on the hidden station, under the beeps

export interface Sound {
  /** Makes the graph on the first call, wakes it afterwards. */
  start(): void;
  /** Whether the graph exists and the browser lets it play (waits a moment for it to wake). */
  running(): Promise<boolean>;
  /**
   * Fades the music to `to` (0..1 of the set volume) over ms, from where it is now; `intro` brings it up
   * from silence on the first song's curve.
   */
  fade(to: number, ms: number, intro?: boolean): void;
  /** Sleeps while there is neither music nor DIAL FX, wakes when there is. */
  sync(): void;
  render(dt: number, now: number): boolean;
}

/** The hidden station's line on the audio clock: up to where it is scheduled, in units from the lock. */
interface MorseSound {
  id: string;
  tl: Timeline;
  until: number;
}

export function createAudio(media: HTMLAudioElement, s: RadioState): Sound {
  const a = s.audio;
  let ac: AudioContext | null = null;
  let params: Record<Key, AudioParam> | null = null;
  let out: GainNode | null = null;
  let fader: GainNode | null = null;
  let fading: Fade = { from: 1, to: 1, at: 0, sec: 0, intro: false };
  let analyser: AnalyserNode | null = null;
  let wave = new Uint8Array(0);
  let beep: GainNode | null = null;
  let morse: MorseSound | null = null;
  const sent: Partial<Record<Key, number>> = {};
  let speed = 0; // MHz per 60 Hz frame, smoothed
  let locked: RadioState['locked'] | 'end' = s.locked;
  let lockAt = s.lockAt;

  function build(ctx: AudioContext) {
    const volume = ctx.createGain();
    volume.gain.value = a.volume;
    volume.connect(ctx.destination);

    const buf = ctx.createBuffer(1, ctx.sampleRate * SOUND.noiseSeconds, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = SOUND.noiseHz;
    band.Q.value = SOUND.noiseQ;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noise.connect(band).connect(noiseGain).connect(volume);
    noise.start();

    const whistle = ctx.createOscillator();
    whistle.type = 'sine';
    const whistleGain = ctx.createGain();
    whistleGain.gain.value = 0;
    whistle.connect(whistleGain).connect(volume);
    whistle.start();

    const tone = ctx.createOscillator();
    tone.type = 'sine';
    tone.frequency.value = MORSE.toneHz;
    beep = ctx.createGain();
    beep.gain.value = 0;
    tone.connect(beep).connect(volume);
    tone.start();

    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 20;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 18500;
    const music = ctx.createGain();
    fader = ctx.createGain();
    analyser = ctx.createAnalyser();
    analyser.fftSize = SOUND.fftSize;
    ctx.createMediaElementSource(media).connect(high).connect(low).connect(music).connect(fader).connect(analyser).connect(volume);

    a.bins = new Uint8Array(analyser.frequencyBinCount);
    wave = new Uint8Array(analyser.fftSize);
    out = volume;
    params = {
      noise: noiseGain.gain,
      whistleHz: whistle.frequency,
      whistle: whistleGain.gain,
      highpass: high.frequency,
      lowpass: low.frequency,
      music: music.gain,
      volume: volume.gain,
    };
  }

  /** Glide a parameter to v, unless it already heads there. */
  function send(key: Key, v: number, t: number) {
    const prev = sent[key];
    if (prev !== undefined && Math.abs(v - prev) <= Math.abs(prev) * 1e-3 + 1e-5) return;
    sent[key] = v;
    params![key].setTargetAtTime(v, t, GLIDE[key]);
  }

  /** The lock click: a short square-wave tick that fades out in 35 ms. */
  function click(ctx: AudioContext) {
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.value = SOUND.click.hz;
    g.gain.setValueAtTime(SOUND.click.gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + SOUND.click.ms / 1000);
    o.connect(g).connect(out!);
    o.start(t);
    o.stop(t + 0.05);
  }

  /** Schedules the beeps that start before BEEP_AHEAD_MS from now and have not been scheduled yet (`units`: the
   *  line's time now; `t`: the audio clock now). Missed ones (a hidden tab, a sleeping context) are skipped. */
  function scheduleBeeps(m: MorseSound, units: number, t: number) {
    const unit = MORSE.unitMs / 1000;
    const ahead = units + BEEP_AHEAD_MS / MORSE.unitMs;
    const from = Math.max(m.until, units);
    const g = beep!.gain;
    for (let p = Math.floor(from / m.tl.length); p * m.tl.length < ahead; p++) {
      for (const mark of m.tl.marks) {
        const at = p * m.tl.length + mark.at;
        if (at < from || at >= ahead) continue;
        const start = t + (at - units) * unit;
        g.setTargetAtTime(BEEP_GAIN, start, BEEP_EDGE);
        g.setTargetAtTime(0, start + mark.len * unit, BEEP_EDGE);
      }
    }
    m.until = ahead;
  }

  const wakeContext = () => {
    if (ac && ac.state !== 'running') ac.resume().catch(() => undefined);
  };

  return {
    start() {
      if (!ac) {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        // Without Web Audio the music still plays, straight from the <audio> element.
        if (!AC) return;
        ac = new AC();
        build(ac);
        locked = s.end ? 'end' : s.locked;
        a.ready = true;
      }
      wakeContext();
    },

    async running() {
      if (!ac) return false;
      if (ac.state !== 'running') {
        // A browser that does not allow it yet leaves resume() pending until the next gesture.
        await Promise.race([ac.resume().catch(() => undefined), new Promise((r) => setTimeout(r, 400))]);
      }
      return ac.state === 'running';
    },

    fade(to: number, ms: number, intro = false) {
      if (!ac || !fader) return;
      const g = fader.gain;
      const t = ac.currentTime;
      const from = intro ? 0 : fadeLevel(fading, t);
      fading = { from, to, at: t, sec: ms / 1000, intro };
      // Cancelling also stops a fade under way; it then goes on from where that one had got to.
      g.cancelScheduledValues(t);
      g.setValueAtTime(from, t);
      const steps = intro ? INTRO_STEPS : 1;
      for (let i = 1; i <= steps; i++) {
        const at = t + (fading.sec * i) / steps;
        g.linearRampToValueAtTime(fadeLevel(fading, at), at);
      }
    },

    sync() {
      if (!ac) return;
      if (a.playing || a.fx) wakeContext();
      else if (ac.state === 'running') ac.suspend().catch(() => undefined);
    },

    render(dt: number, now: number): boolean {
      if (!ac || !params) return false;

      // Dial speed, as the mock measures it (MHz per 60 Hz frame), at any frame rate.
      const keep = Math.pow(SPEED_KEEP, dt / FRAME_MS);
      speed = speed * keep + (dt > 0 ? (Math.abs(s.df) * FRAME_MS) / dt : 0) * (1 - keep);
      if (speed < 1e-5) speed = 0;

      // The end of the dial sounds like a station: the lock click, and the music clean.
      const signal = s.end ? 'end' : s.locked;
      if (signal !== locked) {
        locked = signal;
        if (locked && a.fx && ac.state === 'running') click(ac);
      }

      const t = ac.currentTime;
      const targets = soundTargets({
        strength: s.end ? 1 : s.strength,
        dist: s.end ? 0 : s.dist,
        locked: !!signal,
        moving: movingFrom(speed),
        fx: a.fx,
      });

      // The hidden station: its line in beeps, the music back under them. Leaving it silences the tone at once.
      const station = !s.end && s.locked?.morse ? s.locked : null;
      if (station?.id !== morse?.id || (morse && s.lockAt !== lockAt)) {
        beep!.gain.cancelScheduledValues(t);
        beep!.gain.setTargetAtTime(0, t, BEEP_EDGE);
        morse = station ? { id: station.id, tl: timeline(station.morse!), until: 0 } : null;
        lockAt = s.lockAt;
      }
      if (morse) {
        targets.music *= MORSE_MUSIC;
        if (ac.state === 'running') scheduleBeeps(morse, (now - s.lockAt) / MORSE.unitMs, t);
      }
      for (const key of Object.keys(targets) as (keyof SoundTargets)[]) send(key, targets[key], t);
      send('volume', a.volume, t);

      // The cone and the wall's spectrum follow the music, only while it plays and motion is allowed.
      const listen = a.playing && !s.reduceMotion && !!analyser;
      const fall = Math.pow(CONE_FALL, dt / FRAME_MS);
      if (listen) {
        analyser!.getByteFrequencyData(a.bins);
        analyser!.getByteTimeDomainData(wave);
        let peak = 0;
        for (let i = 0; i < wave.length; i++) peak = Math.max(peak, Math.abs(wave[i] - 128));
        a.level = Math.max(peak / 128, a.level * fall);
      } else if (a.level > 0) {
        a.level = a.level < 0.002 ? 0 : a.level * fall;
      }
      return speed > 0 || listen || a.level > 0 || (!!morse && ac.state === 'running');
    },
  };
}

// MusicBox — metronome: oscillator clicks routed through the engine's master
// gain, so the volume slider and the shared AudioContext clock apply to it
// like any other sound. Timing uses the classic lookahead pattern: a 25ms
// interval schedules clicks ~120ms ahead on the audio clock, which stays
// sample-accurate even when the UI thread is busy. Downbeats (beat 0 of the
// bar) get a higher, louder click.

import { getContext, getMasterDestination, unlockAudio } from "./engine.js";

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.12;
const MIN_BPM = 40;
const MAX_BPM = 240;

export class Metronome {
  constructor() {
    this.bpm = 100;
    this.beatsPerBar = 4;
    this.running = false;
    this.onBeat = null; // (beatInBar, isDownbeat) — visual pulse, tied to the audio clock
    this._timer = null;
    this._nextTime = 0;
    this._beat = 0;
  }

  start() {
    if (this.running) return;
    unlockAudio();
    const ctx = getContext();
    this.running = true;
    this._beat = 0;
    this._nextTime = ctx.currentTime + 0.06;
    this._timer = setInterval(() => this.#schedule(), LOOKAHEAD_MS);
  }

  stop() {
    this.running = false;
    clearInterval(this._timer);
    this._timer = null;
  }

  setBpm(bpm) {
    this.bpm = Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)));
  }

  #schedule() {
    const ctx = getContext();
    while (this._nextTime < ctx.currentTime + SCHEDULE_AHEAD_SEC) {
      const beatInBar = this._beat % this.beatsPerBar;
      this.#click(this._nextTime, beatInBar === 0);
      const delayMs = Math.max(0, (this._nextTime - ctx.currentTime) * 1000);
      setTimeout(() => {
        if (this.running) this.onBeat?.(beatInBar, beatInBar === 0);
      }, delayMs);
      this._nextTime += 60 / this.bpm;
      this._beat++;
    }
  }

  #click(time, accent) {
    const ctx = getContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = accent ? 2000 : 1400;
    gain.gain.setValueAtTime(accent ? 0.5 : 0.3, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
    osc.connect(gain);
    gain.connect(getMasterDestination());
    osc.start(time);
    osc.stop(time + 0.06);
  }
}

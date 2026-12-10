// MusicBox — audio engine: one shared AudioContext, master volume,
// sample caching, and latency measurement.
//
// Latency strategy (touch → sound):
//  1. `latencyHint: "interactive"` asks the browser for the smallest buffer.
//  2. The context is created at page load and resumed on the first gesture,
//     so by the time a key is touched the pipeline is already running.
//  3. Notes are started immediately in the pointerdown handler — no
//     requestAnimationFrame or network round-trip in between.
//  4. Samples are cached in CacheStorage after the first visit.
//
// What we measure (shown in Settings → Advanced):
//  - context.baseLatency:   the browser's own processing buffer.
//  - context.outputLatency: hardware/OS output path (Chrome Android exposes it).
//  - touch→sound:           ms from the pointerdown event to smplr dispatching
//                           the note into the audio engine (onStart callback).
//                           Add base+output for the full path to the speaker.

import { SplendidGrandPiano, DrumMachine, Reverb, CacheStorage } from "../../vendor/smplr.mjs";
import { fetchMachineInstrument, localPackInstrument } from "./machines.js";

let context = null;
let masterGain = null;
let lastTouchPerf = null; // performance.now() of the latest key touch
let lastTouchToStartMs = null;

export function getContext() {
  if (!context) {
    context = new AudioContext({ latencyHint: "interactive" });
    masterGain = context.createGain();
    masterGain.connect(context.destination);
  }
  return context;
}

/** Call from any user gesture — safe to call repeatedly. */
export function unlockAudio() {
  const ctx = getContext();
  if (ctx.state !== "running") ctx.resume();
}

export function setMasterVolume(value01) {
  getContext();
  // Perceptual taper: square the linear slider value.
  masterGain.gain.value = value01 * value01;
}

export function getMasterDestination() {
  getContext();
  return masterGain;
}

/** Record a key touch so the next onStart can compute touch→sound latency. */
export function markTouch() {
  lastTouchPerf = performance.now();
}

// smplr's cache can retain non-200 responses. Evict an error response so
// a retry can actually reach the server and expose the failure to the view.
const sampleStorage = CacheStorage();
const checkedSamples = {
  async fetch(url) {
    const response = await sampleStorage.fetch(url);
    if (response.ok) return response;
    try { await (await caches.open('smplr')).delete(url); } catch { /* cache is optional */ }
    throw new Error(`Sound download failed (${response.status})`);
  },
};

function onNoteStart() {
  if (lastTouchPerf != null) {
    lastTouchToStartMs = Math.round(performance.now() - lastTouchPerf);
    lastTouchPerf = null;
  }
}

export function getLatencyInfo() {
  const ctx = getContext();
  return {
    state: ctx.state,
    sampleRate: ctx.sampleRate,
    baseLatencyMs: ctx.baseLatency != null ? Math.round(ctx.baseLatency * 1000) : null,
    outputLatencyMs: ctx.outputLatency != null ? Math.round(ctx.outputLatency * 1000) : null,
    touchToStartMs: lastTouchToStartMs,
  };
}

/**
 * Create the Salamander Grand Piano (via smplr's SplendidGrandPiano).
 * Samples stream from smpldsnds.github.io and are cached in CacheStorage,
 * so only the first visit downloads them. The view waits for decoding to
 * finish before enabling playback.
 */
export function createPiano({ onLoadProgress } = {}) {
  const ctx = getContext();
  const piano = SplendidGrandPiano(ctx, {
    destination: masterGain,
    storage: checkedSamples,
    onStart: onNoteStart,
    onLoadProgress,
  });
  // Concert-hall reverb on a send bus; mix 0 = off.
  piano.output.addEffect("reverb", Reverb(ctx), 0);
  return piano;
}

export function setReverbMix(piano, mix01) {
  piano.output.setEffectMix("reverb", mix01);
}

/**
 * Create a drum machine (via smplr's DrumMachine) for the pad grid.
 * `pack` is one of the PACKS entries: a `machine` pack streams one of
 * smplr's built-ins ("TR-808", "Casio-RZ1") from the smpldsnds CDN, a
 * `local` pack loads vendored acoustic one-shots from samples/<pack>/.
 * Both share the CacheStorage cache; drums.start({ note: "<sample name>" })
 * plays a pad.
 */
export async function createDrums({
  pack,
  onLoadProgress,
  context,
  destination,
  scheduler,
} = {}) {
  // Tests inject an OfflineAudioContext (+ destination + immediate
  // scheduler) so the harness exercises this exact function — the same
  // wiring the app plays through — instead of re-assembling its own.
  const ctx = context ?? getContext();
  const instrument = pack.local
    ? localPackInstrument(pack)
    : await fetchMachineInstrument(pack.machine);
  return DrumMachine(ctx, {
    instrument,
    destination: destination ?? (context ? undefined : masterGain),
    storage: checkedSamples,
    onStart: onNoteStart,
    onLoadProgress,
    scheduler,
  });
}

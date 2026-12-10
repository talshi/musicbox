// MusicBox — take recorder: captures pad/kit hits as {t, slot} events with
// millisecond offsets, and keeps finished takes in localStorage so they
// survive reloads. Velocity is not recorded: both views play every hit at a
// fixed per-slot velocity for the current pack. Recording is view-agnostic
// (slot indices), so a take made
// on the pad grid replays on the visual kit and vice versa.

const TAKES_KEY = "musicbox:takes";
const MAX_TAKES = 20; // drop the oldest beyond this; takes are tiny

export function loadTakes() {
  try {
    const takes = JSON.parse(localStorage.getItem(TAKES_KEY) ?? "[]");
    return Array.isArray(takes) ? takes : [];
  } catch {
    return [];
  }
}

export function saveTake(take) {
  const takes = [take, ...loadTakes()].slice(0, MAX_TAKES);
  localStorage.setItem(TAKES_KEY, JSON.stringify(takes));
  return takes;
}

export class Recorder {
  constructor() {
    this.active = false;
    this.base = 0;
    this.events = [];
  }

  start() {
    this.active = true;
    this.base = performance.now();
    this.events = [];
  }

  record(slotIndex) {
    if (!this.active) return;
    this.events.push({ t: Math.round(performance.now() - this.base), slot: slotIndex });
  }

  /** Returns the finished take, or null when nothing was recorded. */
  stop() {
    this.active = false;
    if (this.events.length === 0) return null;
    return {
      id: Date.now(),
      durationMs: this.events[this.events.length - 1].t,
      events: this.events,
    };
  }
}

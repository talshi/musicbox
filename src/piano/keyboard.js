// MusicBox — piano keyboard: rendering, multi-touch playing with glissando,
// pinch/scroll zoom via the minimap rail, and computer-keyboard input.
//
// Range: full 88 keys, A0 (MIDI 21) to C8 (MIDI 108).
// The keyboard itself is always LTR (low notes on the left) even in a Hebrew UI.

const MIDI_MIN = 21;
const MIDI_MAX = 108;
const BLACK_OFFSETS = new Set([1, 3, 6, 8, 10]); // semitone offsets inside an octave

const NOTE_NAMES_LATIN = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const NOTE_NAMES_HEBREW = ["דו", "דו♯", "רה", "רה♯", "מי", "פה", "פה♯", "סול", "סול♯", "לה", "לה♯", "סי"];

// Zoom bounds for the white-key width, in CSS pixels.
const MIN_WHITE_W = 14; // all 88 keys nearly fit a phone screen
const MAX_WHITE_W = 120;

// Computer keyboard → semitone offset from the anchor C, keyed by physical
// key code (event.code) so the mapping works with any input language —
// including a Hebrew keyboard layout, where event.key would be a Hebrew letter.
// White keys: A S D F G H J K (then O L P ; ' for the next few),
// black keys: W E   T Y U   O P — the row above, like on a real piano.
const KEY_MAP = {
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7,
  KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14,
  KeyP: 15, Semicolon: 16, Quote: 17,
};
// What each mapped key shows on its badge.
const KEY_BADGES = {
  KeyA: "A", KeyW: "W", KeyS: "S", KeyE: "E", KeyD: "D", KeyF: "F", KeyT: "T",
  KeyG: "G", KeyY: "Y", KeyH: "H", KeyU: "U", KeyJ: "J", KeyK: "K", KeyO: "O",
  KeyL: "L", KeyP: "P", Semicolon: ";", Quote: "'",
};
const BASE_MIDI = 60; // C4 — the anchor: A plays middle C, K the C above it.

// Kids display aids (Boomwhackers/Chroma-Notes standard pitch colors):
// C red, D orange, E yellow, F green, G light blue, A purple, B pink.
// Each entry: [resting color, pressed color].
const PITCH_COLORS = {
  0: ["#ef6a63", "#d64940"],
  2: ["#f2a355", "#e08a33"],
  4: ["#f0e26b", "#d6c53f"],
  5: ["#6fc46f", "#4da94d"],
  7: ["#6fc7e8", "#42a9d4"],
  9: ["#b08be0", "#9266cc"],
  11: ["#ef8fbf", "#dd66a4"],
};

// Five-finger home position: C D E F G of the anchor octave = fingers 1-5.
const FIVE_FINGER_OFFSETS = [0, 2, 4, 5, 7];

const isBlack = (midi) => BLACK_OFFSETS.has(midi % 12);
const midiToLatin = (midi) => NOTE_NAMES_LATIN[midi % 12] + (Math.floor(midi / 12) - 1);
const midiToHebrew = (midi) => NOTE_NAMES_HEBREW[midi % 12];

export class PianoKeyboard {
  /**
   * @param {HTMLElement} scrollEl  the .keyboard-scroll container
   * @param {HTMLElement} minimapEl the .minimap rail
   * @param {{onNoteOn(midi:number, velocity:number):void,
   *          onNoteOff(midi:number):void}} handlers
   */
  constructor(scrollEl, minimapEl, handlers, { lesson = false, lessonRangeEnd = 72 } = {}) {
    this.scrollEl = scrollEl;
    this.minimapEl = minimapEl;
    this.handlers = handlers;
    this.lesson = lesson;

    this.whiteWidth = 44;
    this.labelMode = "off"; // "off" | "latin" | "hebrew"
    this.activePointers = new Map(); // pointerId → midi
    this.activeMidis = new Map(); // midi → count of sources holding it
    this.keysByMidi = new Map(); // midi → element
    this.shortcutHints = true; // show A-K / W-U badges on the mapped keys
    this.anchorMidi = BASE_MIDI; // lowest C visible on screen; shortcuts follow it
    this.keyColorsOn = false;
    this.fiveFingerOn = false;

    this.#build(lessonRangeEnd);
    this.#bindPointerEvents();
    this.#bindMinimap();
    this.#bindComputerKeyboard();
  }

  // ---------- rendering ----------

  #build(lessonRangeEnd) {
    const kb = document.createElement("div");
    kb.className = "keyboard";
    kb.dir = "ltr";

    // White keys: flex row. Black keys: absolutely positioned above them.
    let whiteIndex = 0;
    const min = this.lesson ? 59 : MIDI_MIN, max = this.lesson ? lessonRangeEnd : MIDI_MAX;
    for (let midi = min; midi <= max; midi++) {
      if (isBlack(midi)) continue;
      const key = document.createElement("div");
      key.className = "key white";
      key.dataset.midi = midi;
      key.appendChild(this.#makeLabel(midi));
      kb.appendChild(key);
      this.keysByMidi.set(midi, key);
      whiteIndex++;
    }

    whiteIndex = 0;
    for (let midi = min; midi <= max; midi++) {
      if (isBlack(midi)) {
        const key = document.createElement("div");
        key.className = "key black";
        key.dataset.midi = midi;
        // Between the previous and next white keys, shifted slightly right
        // (black keys are not exactly centered between whites on a real piano).
        key.style.left = `calc(var(--white-w) * ${whiteIndex - 0.34})`;
        key.appendChild(this.#makeLabel(midi));
        kb.appendChild(key);
        this.keysByMidi.set(midi, key);
      } else {
        whiteIndex++;
      }
    }

    this.scrollEl.appendChild(kb);
    this.keyboardEl = kb;
    if (this.lesson) {
      kb.classList.add("lesson-keyboard");
      kb.style.setProperty("--lesson-white-keys", String(whiteIndex));
    } else {
      this.#buildMinimapKeys();
      this.setWhiteWidth(this.#defaultWhiteWidth(), { centerMidi: BASE_MIDI });
    }
  }

  #makeLabel(midi) {
    const label = document.createElement("span");
    label.className = "label" + (midi === BASE_MIDI ? " c4" : "");
    label.dataset.midi = midi;
    label.hidden = true;
    return label;
  }

  #buildMinimapKeys() {
    const strip = document.createElement("div");
    strip.className = "keys-strip";
    for (let midi = MIDI_MIN; midi <= MIDI_MAX; midi++) {
      const mk = document.createElement("div");
      mk.className = "mk" + (isBlack(midi) ? " black" : "");
      strip.appendChild(mk);
    }
    const viewport = document.createElement("div");
    viewport.className = "viewport";
    this.minimapEl.append(strip, viewport);
    this.minimapViewport = viewport;
  }

  #defaultWhiteWidth() {
    // Aim for about 2 octaves (14 white keys) on screen.
    return Math.min(MAX_WHITE_W, Math.max(MIN_WHITE_W, this.scrollEl.clientWidth / 14));
  }

  /** Note labels: "off" | "latin" | "hebrew". Only C notes get labels. */
  setLabelMode(mode) {
    this.labelMode = mode;
    for (const [midi, key] of this.keysByMidi) {
      const label = key.querySelector(".label");
      const show = mode !== "off" && midi % 12 === 0;
      label.hidden = !show;
      if (show) label.textContent = mode === "latin" ? midiToLatin(midi) : midiToHebrew(midi);
    }
  }

  /** Show/hide the computer-keyboard letter badges on the mapped keys. */
  setShortcutHints(on) {
    this.shortcutHints = on;
    this.#renderShortcutHints();
  }

  /** Draw badges for the current anchor octave; follows the visible octave. */
  #renderShortcutHints() {
    for (const el of this.keyboardEl.querySelectorAll(".shortcut")) el.remove();
    if (!this.shortcutHints) return;
    for (const [code, offset] of Object.entries(KEY_MAP)) {
      const midi = this.anchorMidi + offset;
      const key = this.keysByMidi.get(midi);
      if (!key) continue;
      const badge = document.createElement("span");
      badge.className = "shortcut";
      badge.textContent = KEY_BADGES[code];
      key.appendChild(badge);
    }
    // Badges were recreated — reapply the pitch rings (and bottom dots on
    // keys that have no badge).
    this.#renderKidDots();
  }

  /**
   * The shortcuts anchor is the octave on screen right now: A plays the
   * lowest (leftmost) C visible in the viewport. Scroll or zoom anywhere and
   * the badges — and what A-K play — follow.
   */
  #updateAnchor() {
    if (this.lesson) return;
    const viewLeft = this.scrollEl.scrollLeft;
    let anchor = null;
    for (let midi = MIDI_MIN; midi <= MIDI_MAX; midi++) {
      if (midi % 12 !== 0) continue; // C notes only
      const key = this.keysByMidi.get(midi);
      if (key.offsetLeft + key.offsetWidth > viewLeft + 1) {
        anchor = midi;
        break;
      }
    }
    if (anchor == null) anchor = 108; // scrolled past the end: stay on C8
    if (anchor !== this.anchorMidi) {
      this.anchorMidi = anchor;
      this.#renderShortcutHints();
      this.#renderFingerHints();
    }
  }

  // ---------- zoom & scroll ----------

  setWhiteWidth(width, { centerMidi, anchorX } = {}) {
    const clamped = Math.min(MAX_WHITE_W, Math.max(MIN_WHITE_W, width));
    const scroller = this.scrollEl;

    // Keep the point under anchorX (or a note) stable while zooming.
    let anchorRatio = 0.5;
    let anchorScroll = scroller.scrollLeft + scroller.clientWidth / 2;
    if (anchorX != null) {
      anchorScroll = scroller.scrollLeft + anchorX;
    } else if (centerMidi != null) {
      anchorScroll = this.#midiToX(centerMidi);
    }
    const oldWidth = this.whiteWidth || clamped;
    anchorRatio = anchorScroll / (52 * oldWidth);

    this.whiteWidth = clamped;
    this.keyboardEl.style.setProperty("--white-w", `${clamped}px`);

    scroller.scrollLeft = anchorRatio * 52 * clamped - (anchorX != null ? anchorX : scroller.clientWidth / 2);
    this.#syncMinimap();
    this.#updateAnchor();
  }

  #midiToX(midi) {
    const el = this.keysByMidi.get(midi);
    if (!el) return 0;
    return el.offsetLeft + el.offsetWidth / 2;
  }

  centerOn(midi) {
    const target = this.#midiToX(midi) - this.scrollEl.clientWidth / 2;
    this.scrollEl.scrollLeft = Math.max(0, target);
    this.#syncMinimap();
    this.#updateAnchor();
  }

  #syncMinimap() {
    const { scrollLeft, clientWidth, scrollWidth } = this.scrollEl;
    if (!scrollWidth || !this.minimapViewport) return;
    this.minimapViewport.style.left = `${(scrollLeft / scrollWidth) * 100}%`;
    this.minimapViewport.style.width = `${(clientWidth / scrollWidth) * 100}%`;
  }

  // ---------- playing ----------

  #noteOn(midi, velocity) {
    const count = this.activeMidis.get(midi) ?? 0;
    this.activeMidis.set(midi, count + 1);
    if (count === 0) {
      this.keysByMidi.get(midi)?.classList.add("active");
      this.handlers.onNoteOn(midi, velocity);
    }
  }

  #noteOff(midi) {
    const count = this.activeMidis.get(midi) ?? 0;
    if (count <= 1) {
      this.activeMidis.delete(midi);
      this.keysByMidi.get(midi)?.classList.remove("active");
      this.handlers.onNoteOff(midi);
    } else {
      this.activeMidis.set(midi, count - 1);
    }
  }

  /** Velocity from where the key was touched: bottom of key = harder. */
  #velocityFromEvent(event, keyEl) {
    const rect = keyEl.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    return Math.round(55 + 72 * frac); // 55..127
  }

  #keyAtPoint(x, y) {
    const el = document.elementFromPoint(x, y);
    const key = el?.closest?.(".key");
    return key && this.keyboardEl.contains(key) ? key : null;
  }

  #bindPointerEvents() {
    const kb = this.keyboardEl;

    kb.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      const key = event.target.closest(".key");
      if (!key) return;
      kb.setPointerCapture(event.pointerId);
      const midi = Number(key.dataset.midi);
      this.activePointers.set(event.pointerId, midi);
      this.#noteOn(midi, this.#velocityFromEvent(event, key));
    });

    kb.addEventListener("pointermove", (event) => {
      const current = this.activePointers.get(event.pointerId);
      if (current == null) return;
      // Glissando: sliding a held finger onto a neighbour key plays it.
      const key = this.#keyAtPoint(event.clientX, event.clientY);
      const midi = key ? Number(key.dataset.midi) : null;
      if (midi != null && midi !== current) {
        this.#noteOff(current);
        this.activePointers.set(event.pointerId, midi);
        this.#noteOn(midi, this.#velocityFromEvent(event, key));
      }
    });

    const release = (event) => {
      const midi = this.activePointers.get(event.pointerId);
      if (midi == null) return;
      this.activePointers.delete(event.pointerId);
      this.#noteOff(midi);
    };
    kb.addEventListener("pointerup", release);
    kb.addEventListener("pointercancel", release);

    if (this.lesson) return;
    // Desktop trackpad: ctrl+wheel is a pinch gesture → zoom; wheel = scroll.
    this.scrollEl.addEventListener(
      "wheel",
      (event) => {
        if (event.ctrlKey) {
          event.preventDefault();
          const factor = event.deltaY < 0 ? 1.1 : 0.9;
          this.setWhiteWidth(this.whiteWidth * factor, { anchorX: event.clientX - this.scrollEl.getBoundingClientRect().left });
        }
      },
      { passive: false }
    );

    this.scrollEl.addEventListener("scroll", () => {
      this.#syncMinimap();
      this.#updateAnchor();
    }, { passive: true });
    this.resizeObserver = new ResizeObserver(() => this.#syncMinimap());
    this.resizeObserver.observe(this.scrollEl);
  }

  // ---------- minimap: drag to scroll, pinch to zoom ----------

  #bindMinimap() {
    if (this.lesson) return;
    const map = this.minimapEl;
    const gestures = new Map(); // pointerId → clientX
    let pinchStartDist = 0;
    let pinchStartWidth = 0;

    const scrollToClientX = (clientX) => {
      const rect = map.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      this.scrollEl.scrollLeft = ratio * this.scrollEl.scrollWidth - this.scrollEl.clientWidth / 2;
    };

    map.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      map.setPointerCapture(event.pointerId);
      gestures.set(event.pointerId, event.clientX);
      if (gestures.size === 2) {
        const [a, b] = [...gestures.values()];
        pinchStartDist = Math.abs(a - b);
        pinchStartWidth = this.whiteWidth;
      } else {
        scrollToClientX(event.clientX);
      }
    });

    map.addEventListener("pointermove", (event) => {
      if (!gestures.has(event.pointerId)) return;
      gestures.set(event.pointerId, event.clientX);
      if (gestures.size === 2) {
        const [a, b] = [...gestures.values()];
        const dist = Math.abs(a - b);
        if (pinchStartDist > 0 && dist > 0) {
          this.setWhiteWidth((pinchStartWidth * dist) / pinchStartDist);
        }
      } else {
        scrollToClientX(event.clientX);
      }
    });

    const end = (event) => {
      gestures.delete(event.pointerId);
      if (gestures.size < 2) pinchStartDist = 0;
    };
    map.addEventListener("pointerup", end);
    map.addEventListener("pointercancel", end);
  }

  // ---------- computer keyboard ----------

  #bindComputerKeyboard() {
    this.heldKeys = new Map(); // physical key code → midi
    this.#updateAnchor();

    this._onKeyDown = (event) => {
      if (event.repeat || event.target.matches("input, select, textarea")) return;
      const code = event.code;
      if (code === "KeyZ" || code === "KeyX") {
        if (this.lesson) return;
        // Octave navigation: scroll the view one octave; the anchor follows.
        const octavePx = 7 * this.whiteWidth;
        this.scrollEl.scrollLeft += code === "KeyX" ? octavePx : -octavePx;
        this.#updateAnchor();
        return;
      }
      const offset = KEY_MAP[code];
      if (offset == null) return;
      const midi = this.anchorMidi + offset;
      if (!this.keysByMidi.has(midi) || this.heldKeys.has(code)) return;
      this.heldKeys.set(code, midi);
      this.#noteOn(midi, 96);
    };
    this._onKeyUp = (event) => {
      const midi = this.heldKeys.get(event.code);
      if (midi == null) return;
      this.heldKeys.delete(event.code);
      this.#noteOff(midi);
    };
    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
  }

  /** Kids mode: a small pitch-colored dot on each white key (like stickers). */
  setKeyColors(on) {
    this.keyColorsOn = on;
    this.#renderKidDots();
  }

  /** Draw the pitch coloring and the Middle C marker. A white key with a
      shortcut badge gets a colored ring around the badge; a key without one
      gets a small dot at the bottom. The marker sits at the top of C4. */
  #renderKidDots() {
    for (const el of this.keyboardEl.querySelectorAll(".pitch-dot, .mid-c-dot")) {
      el.remove();
    }
    for (const el of this.keyboardEl.querySelectorAll(".shortcut")) {
      el.style.removeProperty("border-color");
      el.style.removeProperty("color");
      el.style.removeProperty("opacity");
    }
    if (this.keyColorsOn) {
      for (const [midi, key] of this.keysByMidi) {
        if (isBlack(midi)) continue;
        const colors = PITCH_COLORS[midi % 12];
        if (!colors) continue;
        const badge = key.querySelector(".shortcut");
        if (badge) {
          badge.style.borderColor = colors[0];
          badge.style.color = colors[0];
          badge.style.opacity = "1";
        } else {
          const dot = document.createElement("span");
          dot.className = "pitch-dot";
          dot.style.background = colors[0];
          key.appendChild(dot);
        }
      }
    }
    if (this.middleCOn) {
      const key = this.keysByMidi.get(BASE_MIDI);
      if (key) {
        const dot = document.createElement("span");
        dot.className = "mid-c-dot";
        key.appendChild(dot);
      }
    }
  }

  /** Kids mode: numbers 1-5 on the C-G home position of the visible octave. */
  setFiveFinger(on) {
    this.fiveFingerOn = on;
    this.#renderFingerHints();
  }

  /** Draw finger numbers for the current anchor octave; follows the view. */
  #renderFingerHints() {
    for (const el of this.keyboardEl.querySelectorAll(".finger")) el.remove();
    if (!this.fiveFingerOn) return;
    FIVE_FINGER_OFFSETS.forEach((offset, i) => {
      const key = this.keysByMidi.get(this.anchorMidi + offset);
      if (!key) return;
      const badge = document.createElement("span");
      badge.className = "finger";
      badge.textContent = String(i + 1);
      key.appendChild(badge);
    });
  }

  /** Kids mode: ringed marker on Middle C (C4, midi 60), distinct from the
      pitch dots. */
  setMiddleCMarker(on) {
    this.middleCOn = on;
    this.#renderKidDots();
  }

  setLessonNote(midi, demo = false) {
    for (const [number, key] of this.keysByMidi) {
      key.classList.toggle("lesson-target", number === midi && !demo);
      key.classList.toggle("lesson-demo-key", number === midi && demo);
    }
  }

  /** Remove window-level listeners when the view is torn down. */
  destroy() {
    this.resizeObserver?.disconnect();
    window.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("keyup", this._onKeyUp);
  }
}

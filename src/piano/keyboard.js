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

// Computer keyboard → semitone offset from C4 (two rows, like common DAWs).
const KEY_MAP = {
  a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11,
  k: 12, o: 13, l: 14, p: 15, ";": 16, "'": 17,
};
const BASE_MIDI = 60; // C4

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
  constructor(scrollEl, minimapEl, handlers) {
    this.scrollEl = scrollEl;
    this.minimapEl = minimapEl;
    this.handlers = handlers;

    this.whiteWidth = 44;
    this.labelMode = "off"; // "off" | "latin" | "hebrew"
    this.activePointers = new Map(); // pointerId → midi
    this.activeMidis = new Map(); // midi → count of sources holding it
    this.keysByMidi = new Map(); // midi → element

    this.#build();
    this.#bindPointerEvents();
    this.#bindMinimap();
    this.#bindComputerKeyboard();
  }

  // ---------- rendering ----------

  #build() {
    const kb = document.createElement("div");
    kb.className = "keyboard";
    kb.dir = "ltr";

    // White keys: flex row. Black keys: absolutely positioned above them.
    let whiteIndex = 0;
    for (let midi = MIDI_MIN; midi <= MIDI_MAX; midi++) {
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
    for (let midi = MIDI_MIN; midi <= MIDI_MAX; midi++) {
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
    this.#buildMinimapKeys();
    this.setWhiteWidth(this.#defaultWhiteWidth(), { centerMidi: BASE_MIDI });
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
  }

  #syncMinimap() {
    const { scrollLeft, clientWidth, scrollWidth } = this.scrollEl;
    if (!scrollWidth) return;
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

    this.scrollEl.addEventListener("scroll", () => this.#syncMinimap(), { passive: true });
    new ResizeObserver(() => this.#syncMinimap()).observe(this.scrollEl);
  }

  // ---------- minimap: drag to scroll, pinch to zoom ----------

  #bindMinimap() {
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
    this.heldKeys = new Map(); // keyboard event key → midi
    this.octaveShift = 0;

    window.addEventListener("keydown", (event) => {
      if (event.repeat || event.target.matches("input, select, textarea")) return;
      const k = event.key.toLowerCase();
      if (k === "z" || k === "x") {
        this.octaveShift += k === "x" ? 12 : -12;
        this.octaveShift = Math.max(-36, Math.min(36, this.octaveShift));
        return;
      }
      const offset = KEY_MAP[k];
      if (offset == null) return;
      const midi = BASE_MIDI + this.octaveShift + offset;
      if (midi < MIDI_MIN || midi > MIDI_MAX || this.heldKeys.has(k)) return;
      this.heldKeys.set(k, midi);
      this.#noteOn(midi, 96);
    });

    window.addEventListener("keyup", (event) => {
      const midi = this.heldKeys.get(event.key.toLowerCase());
      if (midi == null) return;
      this.heldKeys.delete(event.key.toLowerCase());
      this.#noteOff(midi);
    });
  }
}

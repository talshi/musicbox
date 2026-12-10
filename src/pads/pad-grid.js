// MusicBox — generic pad grid: a 4x4 MPC-style grid of sample slots.
// The grid knows nothing about drums: it renders slots, reports hits, and
// shows optional computer-keyboard badges. Packs (packs.js) decide which
// sample each slot plays; the view (pads-view.js) owns the audio.

import { t, getLanguage } from "../i18n.js";

// Physical-position mapping (event.code) so badges match the keys under the
// user's fingers even with a Hebrew keyboard layout. Rows mirror the grid:
// top row 1 2 3 4, then Q W E R, A S D F, bottom row Z X C V.
const ROW_CODES = [
  ["Digit1", "Digit2", "Digit3", "Digit4"],
  ["KeyQ", "KeyW", "KeyE", "KeyR"],
  ["KeyA", "KeyS", "KeyD", "KeyF"],
  ["KeyZ", "KeyX", "KeyC", "KeyV"],
];
const BADGE_LETTERS = {
  Digit1: "1", Digit2: "2", Digit3: "3", Digit4: "4",
  KeyQ: "Q", KeyW: "W", KeyE: "E", KeyR: "R",
  KeyA: "A", KeyS: "S", KeyD: "D", KeyF: "F",
  KeyZ: "Z", KeyX: "X", KeyC: "C", KeyV: "V",
};

export class PadGrid {
  /**
   * @param {HTMLElement} container
   * @param {{onHit: (slotIndex: number) => void}} handlers
   */
  constructor(container, handlers) {
    this.container = container;
    this.handlers = handlers;
    this.slots = [];
    this.pads = []; // element per slot index
    this.hitTimers = new Map();
    this.badgesOn = true;
    this.colorsOn = true;
    this.gridEl = document.createElement("div");
    // LTR inside the RTL page so pad order and keyboard rows match exactly.
    this.gridEl.className = "pad-grid";
    this.gridEl.dir = "ltr";
    container.appendChild(this.gridEl);
    this.#bindComputerKeyboard();
  }

  /** Render 16 slots. Top visual row = slots 12-15, bottom row = 0-3. */
  render(slots) {
    this.#clearHitTimers();
    this.slots = slots;
    this.pads = new Array(slots.length).fill(null);
    this.gridEl.innerHTML = "";
    const lang = getLanguage();
    for (let row = 3; row >= 0; row--) {
      for (let col = 0; col < 4; col++) {
        const slotIndex = row * 4 + col;
        const slot = slots[slotIndex];
        const pad = document.createElement("button");
        pad.className = "pad";
        pad.dataset.slot = slotIndex;
        pad.style.setProperty("--pad-color", slot.color);
        pad.innerHTML = `
          <span class="pad-badge">${BADGE_LETTERS[ROW_CODES[3 - row][col]]}</span>
          <span class="pad-name">${lang === "he" ? slot.he : slot.en}</span>
        `;
        pad.querySelector(".pad-badge").hidden = !this.badgesOn;
        pad.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          this.hit(slotIndex);
        });
        this.gridEl.appendChild(pad);
        this.pads[slotIndex] = pad;
      }
    }
  }

  setColors(on) {
    this.colorsOn = on;
    this.gridEl.classList.toggle("no-colors", !on);
  }

  setBadges(on) {
    this.badgesOn = on;
    for (const pad of this.pads) {
      if (pad) pad.querySelector(".pad-badge").hidden = !on;
    }
  }

  /** Flash the pad and report the hit. */
  hit(slotIndex) {
    const pad = this.pads[slotIndex];
    if (pad) {
      clearTimeout(this.hitTimers.get(pad));
      pad.classList.add("hit");
      this.hitTimers.set(pad, setTimeout(() => {
        pad.classList.remove("hit");
        this.hitTimers.delete(pad);
      }, 100));
    }
    this.handlers.onHit(slotIndex);
  }

  #bindComputerKeyboard() {
    this._onKeyDown = (event) => {
      if (event.repeat || event.target.matches("input, select, textarea")) return;
      for (let row = 0; row < 4; row++) {
        const col = ROW_CODES[row].indexOf(event.code);
        if (col !== -1) {
          event.preventDefault();
          // Grid rows are bottom-up: row 0 in ROW_CODES is the top visual row.
          this.hit((3 - row) * 4 + col);
          return;
        }
      }
    };
    window.addEventListener("keydown", this._onKeyDown);
  }

  #clearHitTimers() {
    for (const timer of this.hitTimers.values()) clearTimeout(timer);
    this.hitTimers.clear();
  }

  destroy() {
    this.#clearHitTimers();
    window.removeEventListener("keydown", this._onKeyDown);
  }
}

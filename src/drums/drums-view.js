// MusicBox — drums view: a visual kit (Real Drum style) layered on the same
// packs and engine as the pad grid. Each kit piece is a touch zone mapped to
// one semantic slot; tapping it plays the pack's sample for that slot.
//
// Layout is spatial, so the stage stays dir=ltr inside the RTL page. Piece
// rims reuse the slot colors from packs.js, keeping the color language the
// pads established. The pack selector shares the pads settings key, so the
// kit and the pads always play the same pack.

import { t } from "../i18n.js";
import { ICONS } from "../ui/icons.js";
import {
  createDrums,
  setMasterVolume,
  unlockAudio,
  markTouch,
} from "../audio/engine.js";
import { SLOTS, PACKS, DEFAULT_PACK_ID, getPack } from "../pads/packs.js";
import { RecordBar } from "../ui/record-bar.js";

// Same key the pads view uses, so pack + volume follow the user across views.
const SETTINGS_KEY = "musicbox:pads-settings";

const DEFAULT_SETTINGS = {
  volume: 0.8,
  pack: DEFAULT_PACK_ID,
};

// Visual kit: which slot each piece plays, where it sits on the stage
// (percentages of the stage box, which keeps a fixed 16:10 aspect), and
// what it looks like ("cymbal" = gold radial, "drum" = shell with rim).
// Stage coordinates are physical, left-to-right as the player sees the kit.
// Keys reuse the pad grid's physical mapping (event.code, Hebrew-layout
// safe): the same slot plays from the same key on both views.
const KIT_PIECES = [
  { slot: "hh-open", x: 20, y: 4, size: 17, kind: "cymbal", code: "KeyA", key: "A" },
  { slot: "cowbell", x: 42, y: 0, size: 11, kind: "bell", code: "KeyE", key: "E" },
  { slot: "cymbal", x: 66, y: 2, size: 24, kind: "cymbal", code: "KeyQ", key: "Q" },
  { slot: "tom-hi", x: 35, y: 17, size: 17, kind: "drum", code: "KeyF", key: "F" },
  { slot: "tom-mid", x: 56, y: 22, size: 17, kind: "drum", code: "KeyD", key: "D" },
  { slot: "hh-closed", x: 2, y: 32, size: 20, kind: "cymbal", code: "KeyV", key: "V" },
  { slot: "snare", x: 13, y: 58, size: 23, kind: "drum", code: "KeyX", key: "X" },
  { slot: "kick", x: 40, y: 52, size: 26, kind: "drum", bass: true, code: "KeyZ", key: "Z" },
  { slot: "tom-low", x: 68, y: 56, size: 24, kind: "drum", code: "KeyS", key: "S" },
];

const slotById = Object.fromEntries(SLOTS.map((s) => [s.id, s]));

export class DrumsView {
  constructor(container) {
    this.container = container;
    this.settings = this.#loadSettings();
    this.drums = null;
    this.pack = getPack(this.settings.pack);
    this.#build();
    this.#loadPack(this.pack);
  }

  #loadSettings() {
    try {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  #saveSettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
  }

  // ---------- DOM ----------

  #build() {
    this.container.innerHTML = "";
    const view = document.createElement("section");
    view.className = "drums-view";
    const pieces = KIT_PIECES.map((p, i) => {
      const slot = slotById[p.slot];
      return `
        <button class="kit-piece kit-${p.kind}${p.bass ? " kit-bass" : ""}"
                data-piece="${i}"
                style="--x:${p.x}; --y:${p.y}; --size:${p.size}; --pad-color:${slot.color}"
                aria-label="">
          <span class="kit-badge">${p.key}</span>
          <span class="kit-label" data-slot="${p.slot}"></span>
        </button>`;
    }).join("");
    view.innerHTML = `
      <div class="piano-toolbar">
        <button class="icon-btn" id="volume-btn" data-tooltip="">${ICONS.volume}</button>
        <div class="spacer"></div>
        <button class="icon-btn" id="settings-btn" data-tooltip="">${ICONS.settings}</button>
      </div>
      <div class="volume-pop" id="volume-pop" hidden>
        <input type="range" id="volume-slider" min="0" max="1" step="0.01" />
      </div>
      <div class="kit-stage-wrap">
        <div class="kit-stage" id="kit-stage" dir="ltr">${pieces}</div>
      </div>
      <div class="loading-overlay" id="loading">
        <div class="title" id="loading-title"></div>
        <div class="progress-track"><div class="progress-fill" id="progress-fill"></div></div>
        <div class="title" id="loading-count" style="font-size:13px;color:var(--text-dim)"></div>
        <button class="primary-btn" id="start-btn" disabled></button>
      </div>
      <div class="sheet-backdrop" id="settings-sheet">
        <div class="sheet" role="dialog" aria-modal="true">
          <h2 data-i18n-title></h2>
          <div class="setting-row">
            <div><div class="setting-name" data-s="settingPack"></div><div class="setting-hint" data-s="settingPackHint"></div></div>
            <select id="pack-select"></select>
          </div>
          <div class="setting-row">
            <div class="setting-name" data-s="settingLanguage"></div>
            <select id="lang-select">
              <option value="he">עברית</option>
              <option value="en">English</option>
            </select>
          </div>
        </div>
      </div>
    `;
    this.container.appendChild(view);

    this.volumePop = view.querySelector("#volume-pop");
    this.volumeSlider = view.querySelector("#volume-slider");
    this.loadingEl = view.querySelector("#loading");
    this.progressFill = view.querySelector("#progress-fill");
    this.loadingCount = view.querySelector("#loading-count");
    this.startBtn = view.querySelector("#start-btn");
    this.sheet = view.querySelector("#settings-sheet");
    this.packSelect = view.querySelector("#pack-select");
    this.stage = view.querySelector("#kit-stage");

    for (const pack of PACKS) {
      const opt = document.createElement("option");
      opt.value = pack.id;
      this.packSelect.appendChild(opt);
    }
    this.packSelect.value = this.settings.pack;

    this.stage.addEventListener("pointerdown", (e) => {
      const piece = e.target.closest(".kit-piece");
      if (!piece) return;
      e.preventDefault();
      this.#hit(piece);
    });

    this.recordBar = new RecordBar(view.querySelector(".piano-toolbar"), {
      onPlaySlot: (slotIndex) => {
        const slot = SLOTS[slotIndex]?.id;
        const piece = this.stage.querySelector(`[data-piece="${KIT_PIECES.findIndex((p) => p.slot === slot)}"]`);
        if (piece) this.#hit(piece);
      },
    });

    this.#bindToolbar(view);
    this.#bindSettings(view);
    this.#bindKeyboard();
    this.applyStrings();
  }

  applyStrings() {
    const q = (sel) => this.container.querySelector(sel);
    q("#volume-btn").dataset.tooltip = t("tooltipVolume");
    q("#settings-btn").dataset.tooltip = t("tooltipSettings");
    q("#loading-title").textContent = t("loadingPack");
    this.startBtn.textContent = t("startPlaying");
    q("[data-i18n-title]").textContent = t("settingsTitle");
    for (const el of this.container.querySelectorAll("[data-s]")) {
      el.textContent = t(el.dataset.s);
    }
    const lang = document.documentElement.lang;
    q("#lang-select").value = lang;
    for (const opt of this.packSelect.options) {
      const pack = getPack(opt.value);
      opt.textContent = lang === "he" ? pack.he : pack.en;
    }
    for (const label of this.container.querySelectorAll(".kit-label")) {
      const slot = slotById[label.dataset.slot];
      label.textContent = lang === "he" ? slot.he : slot.en;
    }
    for (const piece of this.container.querySelectorAll(".kit-piece")) {
      const label = piece.querySelector(".kit-label");
      piece.setAttribute("aria-label", label.textContent);
    }
  }

  #bindToolbar(view) {
    this.volumeSlider.value = this.settings.volume;
    this.volumeSlider.addEventListener("input", () => {
      this.settings.volume = Number(this.volumeSlider.value);
      setMasterVolume(this.settings.volume);
      this.#saveSettings();
    });

    view.querySelector("#volume-btn").addEventListener("click", () => {
      this.volumePop.hidden = !this.volumePop.hidden;
    });
    this._onDocPointerDown = (e) => {
      if (!this.volumePop.hidden && !e.target.closest("#volume-pop, #volume-btn")) {
        this.volumePop.hidden = true;
      }
    };
    document.addEventListener("pointerdown", this._onDocPointerDown);

    view.querySelector("#settings-btn").addEventListener("click", () => this.sheet.classList.add("open"));
    this.sheet.addEventListener("pointerdown", (e) => {
      if (e.target === this.sheet) this.sheet.classList.remove("open");
    });

    this.startBtn.addEventListener("click", () => {
      unlockAudio();
      this.loadingEl.classList.add("hidden");
    });
  }

  #bindSettings(view) {
    this.packSelect.addEventListener("change", () => {
      this.settings.pack = this.packSelect.value;
      this.#saveSettings();
      this.#loadPack(getPack(this.settings.pack));
    });
    view.querySelector("#lang-select").addEventListener("change", (e) => {
      this.onLanguageChange?.(e.target.value);
    });
  }

  // ---------- audio ----------

  async #loadPack(pack) {
    this.pack = pack;
    this.drums = null;
    setMasterVolume(this.settings.volume);
    this.loadingEl.classList.remove("hidden");
    this.startBtn.disabled = true;
    this.progressFill.style.width = "0%";
    this.loadingCount.textContent = "";
    const drums = await createDrums({
      pack,
      onLoadProgress: ({ loaded, total }) => {
        const pct = total ? (loaded / total) * 100 : 0;
        this.progressFill.style.width = `${pct}%`;
        this.loadingCount.textContent = t("samplesReady", loaded, total);
        if (loaded > 0) this.startBtn.disabled = false;
        if (loaded >= total) {
          setTimeout(() => this.loadingEl.classList.add("hidden"), 400);
        }
      },
    });
    if (this.pack !== pack) return; // a newer pack switch won the race
    this.drums = drums;
    await drums.load;
    if (this.pack === pack) this.startBtn.disabled = false;
  }

  #hit(piece) {
    if (!this.drums) return;
    unlockAudio();
    markTouch();
    const def = KIT_PIECES[Number(piece.dataset.piece)];
    const sampleIndex = SLOTS.findIndex((s) => s.id === def.slot);
    this.recordBar.notifyHit(sampleIndex);
    const sample = this.pack.samples[sampleIndex];
    if (sample) this.drums.start({ note: sample, velocity: 100 });
    piece.classList.add("hit");
    setTimeout(() => piece.classList.remove("hit"), 110);
  }

  #bindKeyboard() {
    this._onKeyDown = (event) => {
      if (event.repeat || event.target.matches("input, select, textarea")) return;
      const index = KIT_PIECES.findIndex((p) => p.code === event.code);
      if (index === -1) return;
      event.preventDefault();
      const piece = this.stage.querySelector(`[data-piece="${index}"]`);
      if (piece) this.#hit(piece);
    };
    window.addEventListener("keydown", this._onKeyDown);
  }

  destroy() {
    this.recordBar?.destroy();
    document.removeEventListener("pointerdown", this._onDocPointerDown);
    window.removeEventListener("keydown", this._onKeyDown);
  }
}

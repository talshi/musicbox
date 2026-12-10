// MusicBox — pads view: toolbar, generic pad grid, pack loading, settings.
// Owns the smplr DrumMachine instance for the selected pack and translates
// pad hits into one-shot samples.

import { t } from "../i18n.js";
import { ICONS } from "../ui/icons.js";
import {
  setMasterVolume,
  unlockAudio,
  markTouch,
} from "../audio/engine.js";
import { PadGrid } from "./pad-grid.js";
import { PackLoader } from "../audio/pack-loader.js";
import { RecordBar } from "../ui/record-bar.js";
import { SLOTS, PACKS, DEFAULT_PACK_ID, getPack, getHitVelocity } from "./packs.js";

const SETTINGS_KEY = "musicbox:pads-settings";

const DEFAULT_SETTINGS = {
  volume: 0.8,
  shortcuts: true, // letter badges on the pads
  colors: true, // per-instrument pad colors
  pack: DEFAULT_PACK_ID,
};

export class PadsView {
  constructor(container) {
    this.container = container;
    this.settings = this.#loadSettings();
    this.loader = new PackLoader();
    this.loadFailed = false;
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
    view.className = "pads-view";
    view.innerHTML = `
      <div class="piano-toolbar">
        <button class="icon-btn" id="volume-btn" data-tooltip="">${ICONS.volume}</button>
        <div class="spacer"></div>
        <button class="icon-btn" id="settings-btn" data-tooltip="">${ICONS.settings}</button>
      </div>
      <div class="volume-pop" id="volume-pop" hidden>
        <input type="range" id="volume-slider" min="0" max="1" step="0.01" />
      </div>
      <div class="pad-grid-wrap" id="pad-grid-wrap"></div>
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
            <div><div class="setting-name" data-s="settingShortcuts"></div><div class="setting-hint" data-s="settingPadShortcutsHint"></div></div>
            <label class="switch"><input type="checkbox" id="shortcuts-toggle" /><span class="track"></span></label>
          </div>
          <div class="setting-row">
            <div><div class="setting-name" data-s="settingPadColors"></div><div class="setting-hint" data-s="settingPadColorsHint"></div></div>
            <label class="switch"><input type="checkbox" id="colors-toggle" /><span class="track"></span></label>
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

    for (const pack of PACKS) {
      const opt = document.createElement("option");
      opt.value = pack.id;
      opt.dataset.pack = pack.id;
      this.packSelect.appendChild(opt);
    }
    this.packSelect.value = this.pack.id;

    this.grid = new PadGrid(view.querySelector("#pad-grid-wrap"), {
      onHit: (slotIndex) => this.#hit(slotIndex),
    });
    this.grid.render(SLOTS);
    this.grid.setBadges(this.settings.shortcuts);
    this.grid.setColors(this.settings.colors);

    this.recordBar = new RecordBar(view.querySelector(".piano-toolbar"), {
      onPlaySlot: (slotIndex) => this.grid.hit(slotIndex),
    });

    this.#bindToolbar(view);
    this.#bindSettings(view);
    this.applyStrings();
  }

  applyStrings() {
    const q = (sel) => this.container.querySelector(sel);
    q("#volume-btn").dataset.tooltip = t("tooltipVolume");
    q("#settings-btn").dataset.tooltip = t("tooltipSettings");
    q("#loading-title").textContent = t("loadingPack");
    this.startBtn.textContent = t(this.loadFailed ? "retrySounds" : "startPlaying");
    if (this.loadFailed) this.loadingCount.textContent = t("loadSoundsFailed");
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
    this.grid?.render(SLOTS);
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
      if (this.loadFailed) {
        this.#loadPack(this.pack);
        return;
      }
      this.loadingEl.classList.add("hidden");
    });
  }

  #bindSettings(view) {
    const shortcutsToggle = view.querySelector("#shortcuts-toggle");
    shortcutsToggle.checked = this.settings.shortcuts;
    shortcutsToggle.addEventListener("change", () => {
      this.settings.shortcuts = shortcutsToggle.checked;
      this.grid.setBadges(this.settings.shortcuts);
      this.#saveSettings();
    });

    const colorsToggle = view.querySelector("#colors-toggle");
    colorsToggle.checked = this.settings.colors;
    colorsToggle.addEventListener("change", () => {
      this.settings.colors = colorsToggle.checked;
      this.grid.setColors(this.settings.colors);
      this.#saveSettings();
    });

    this.packSelect.addEventListener("change", () => {
      this.settings.pack = this.packSelect.value;
      this.#saveSettings();
      this.#loadPack(getPack(this.settings.pack));
    });

    const langSelect = view.querySelector("#lang-select");
    langSelect.addEventListener("change", () => {
      this.onLanguageChange?.(langSelect.value);
    });
  }

  // ---------- audio ----------

  #loadPack(pack) {
    this.pack = pack;
    this.loadFailed = false;
    setMasterVolume(this.settings.volume);
    this.loadingEl.classList.remove('hidden');
    this.startBtn.disabled = true;
    this.startBtn.textContent = t('startPlaying');
    this.progressFill.style.width = '0%';
    this.loadingCount.textContent = '';
    this.recordBar.stopPlayback();
    this.loader.load(pack, {
      progress: ({ loaded, total }) => {
        this.progressFill.style.width = `${total ? (loaded / total) * 100 : 0}%`;
        this.loadingCount.textContent = t('samplesReady', loaded, total);
      },
      ready: () => {
        this.startBtn.disabled = false;
        this.loadingEl.classList.add('hidden');
      },
      failed: () => {
        this.loadFailed = true;
        this.loadingCount.textContent = t('loadSoundsFailed');
        this.startBtn.textContent = t('retrySounds');
        this.startBtn.disabled = false;
      },
    });
  }

  #hit(slotIndex) {
    const instrument = this.loader.current;
    if (!instrument) return;
    unlockAudio();
    markTouch();
    this.recordBar.notifyHit(slotIndex);
    const sample = this.pack.samples[slotIndex];
    if (sample) instrument.start({ note: sample, velocity: getHitVelocity(this.pack, slotIndex) });
  }

  destroy() {
    this.loader.clear();
    this.grid?.destroy();
    this.recordBar?.destroy();
    document.removeEventListener("pointerdown", this._onDocPointerDown);
  }
}

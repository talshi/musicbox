// MusicBox — piano view: toolbar, keyboard, loading overlay, settings.
// Owns the smplr piano instance and translates keyboard events into notes.

import { t } from "../i18n.js";
import { ICONS } from "../ui/icons.js";
import {
  createPiano,
  setReverbMix,
  setMasterVolume,
  unlockAudio,
  markTouch,
  getLatencyInfo,
} from "../audio/engine.js";
import { PianoKeyboard } from "./keyboard.js";

const SETTINGS_KEY = "musicbox:piano-settings";

const DEFAULT_SETTINGS = {
  volume: 0.8, // master gain slider, 0..1
  reverb: 0.25, // send mix, 0 = off
  velocityByTouch: true,
  labels: "off", // "off" | "latin" | "hebrew"
  shortcuts: true, // A-K / W-U letter badges on the mapped keys
  keyColors: false, // kids: Boomwhackers pitch colors on white keys
  fiveFinger: false, // kids: 1-5 numbers on the C-G home position
  middleC: false, // kids: dot marker on Middle C
};

export class PianoView {
  constructor(container, { lesson = false, lessonRangeEnd, onLessonNote, onAudioState } = {}) {
    this.container = container;
    this.lesson = lesson;
    this.onLessonNote = onLessonNote;
    this.onAudioState = onAudioState;
    this.settings = this.#loadSettings();
    this.sustain = false;
    this.audioReady = false;
    this.loadFailed = false;
    this.heldNotes = new Map(); // midi → stop function (notes currently sounding)
    this.sustainedNotes = new Map(); // midi → stop function (key up, pedal down)

    this.#build(lessonRangeEnd);
    this.#initAudio();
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

  #build(lessonRangeEnd) {
    this.container.innerHTML = "";
    const view = document.createElement("section");
    view.className = "piano-view";
    view.innerHTML = `
      <div class="piano-toolbar">
        <button class="icon-btn" id="volume-btn" data-tooltip="">${ICONS.volume}</button>
        <button class="icon-btn" id="sustain-btn" data-tooltip="">${ICONS.sustain}</button>
        <div class="spacer"></div>
        <button class="icon-btn" id="settings-btn" data-tooltip="">${ICONS.settings}</button>
      </div>
      <div class="volume-pop" id="volume-pop" hidden>
        <input type="range" id="volume-slider" min="0" max="1" step="0.01" />
      </div>
      <div class="minimap" id="minimap"></div>
      <div class="keyboard-scroll" id="keyboard-scroll"></div>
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
            <div><div class="setting-name" data-s="settingReverb"></div><div class="setting-hint" data-s="settingReverbHint"></div></div>
            <input type="range" id="reverb-slider" min="0" max="0.6" step="0.05" />
          </div>
          <div class="setting-row">
            <div><div class="setting-name" data-s="settingVelocity"></div><div class="setting-hint" data-s="settingVelocityHint"></div></div>
            <label class="switch"><input type="checkbox" id="velocity-toggle" /><span class="track"></span></label>
          </div>
          <div class="setting-row">
            <div><div class="setting-name" data-s="settingShortcuts"></div><div class="setting-hint" data-s="settingShortcutsHint"></div></div>
            <label class="switch"><input type="checkbox" id="shortcuts-toggle" /><span class="track"></span></label>
          </div>
          <div class="setting-row">
            <div><div class="setting-name" data-s="settingKeyColors"></div><div class="setting-hint" data-s="settingKeyColorsHint"></div></div>
            <label class="switch"><input type="checkbox" id="keycolors-toggle" /><span class="track"></span></label>
          </div>
          <div class="setting-row">
            <div><div class="setting-name" data-s="settingFiveFinger"></div><div class="setting-hint" data-s="settingFiveFingerHint"></div></div>
            <label class="switch"><input type="checkbox" id="fivefinger-toggle" /><span class="track"></span></label>
          </div>
          <div class="setting-row">
            <div><div class="setting-name" data-s="settingMiddleC"></div><div class="setting-hint" data-s="settingMiddleCHint"></div></div>
            <label class="switch"><input type="checkbox" id="middlec-toggle" /><span class="track"></span></label>
          </div>
          <div class="setting-row">
            <div class="setting-name" data-s="settingLabels"></div>
            <select id="labels-select">
              <option value="off" data-s="labelsOff"></option>
              <option value="latin">C D E</option>
              <option value="hebrew">דו רה מי</option>
            </select>
          </div>
          <div class="setting-row">
            <div class="setting-name" data-s="settingLanguage"></div>
            <select id="lang-select">
              <option value="he">עברית</option>
              <option value="en">English</option>
            </select>
          </div>
          <button class="advanced-toggle" id="advanced-toggle">
            <span data-s="advanced"></span><span class="chevron">▾</span>
          </button>
          <div class="advanced-body" id="advanced-body">
            <div class="setting-row">
              <div><div class="setting-name" data-s="settingLatency"></div><div class="setting-hint" data-s="latencyHint"></div></div>
              <div class="latency-readout" id="latency-readout"></div>
            </div>
          </div>
        </div>
      </div>
    `;
    this.container.appendChild(view);
    if (this.lesson) {
      view.classList.add("piano-for-lesson");
      view.querySelector(".piano-toolbar").hidden = true;
      view.querySelector("#minimap").hidden = true;
    }

    this.volumePop = view.querySelector("#volume-pop");
    this.volumeSlider = view.querySelector("#volume-slider");
    this.sustainBtn = view.querySelector("#sustain-btn");
    this.loadingEl = view.querySelector("#loading");
    this.progressFill = view.querySelector("#progress-fill");
    this.loadingCount = view.querySelector("#loading-count");
    this.startBtn = view.querySelector("#start-btn");
    this.sheet = view.querySelector("#settings-sheet");
    this.latencyReadout = view.querySelector("#latency-readout");

    const scrollEl = view.querySelector("#keyboard-scroll");
    this.keyboard = new PianoKeyboard(scrollEl, view.querySelector("#minimap"), {
      onNoteOn: (midi, velocity) => {
        this.#noteOn(midi, velocity);
        if (this.audioReady) this.onLessonNote?.(midi);
      },
      onNoteOff: (midi) => this.#noteOff(midi),
    }, { lesson: this.lesson, lessonRangeEnd });

    this.#bindToolbar(view);
    this.#bindSettings(view);
    this.applyStrings();
  }

  /** Re-apply all user-visible strings (called on language switch). */
  applyStrings() {
    const q = (sel) => this.container.querySelector(sel);
    q("#volume-btn").dataset.tooltip = t("tooltipVolume");
    q("#sustain-btn").dataset.tooltip = t("tooltipSustain");
    q("#settings-btn").dataset.tooltip = t("tooltipSettings");
    q("#loading-title").textContent = t("loadingSamples");
    this.startBtn.textContent = t(this.loadFailed ? "retrySounds" : "startPlaying");
    if (this.loadFailed) this.loadingCount.textContent = t("loadSoundsFailed");
    q("[data-i18n-title]").textContent = t("settingsTitle");
    for (const el of this.container.querySelectorAll("[data-s]")) {
      el.textContent = t(el.dataset.s);
    }
    q("#lang-select").value = document.documentElement.lang;
    this.#updateLatencyReadout();
    if (!this.settings) return;
    this.keyboard?.setLabelMode(this.settings.labels);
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

    this.sustainBtn.addEventListener("click", () => this.#setSustain(!this.sustain));
    this._onSpaceDown = (e) => {
      if (e.code === "Space" && !e.repeat && !e.target.matches("input, select, textarea")) {
        e.preventDefault();
        this.#setSustain(true);
      }
    };
    this._onSpaceUp = (e) => {
      if (e.code === "Space") this.#setSustain(false);
    };
    window.addEventListener("keydown", this._onSpaceDown);
    window.addEventListener("keyup", this._onSpaceUp);

    view.querySelector("#settings-btn").addEventListener("click", () => this.sheet.classList.add("open"));
    this.sheet.addEventListener("pointerdown", (e) => {
      if (e.target === this.sheet) this.sheet.classList.remove("open");
    });

    this.startBtn.addEventListener("click", () => {
      unlockAudio();
      if (this.loadFailed) {
        this.#initAudio();
        return;
      }
      this.loadingEl.classList.add("hidden");
    });
  }

  #bindSettings(view) {
    const reverbSlider = view.querySelector("#reverb-slider");
    reverbSlider.value = this.settings.reverb;
    reverbSlider.addEventListener("input", () => {
      this.settings.reverb = Number(reverbSlider.value);
      if (this.piano) setReverbMix(this.piano, this.settings.reverb);
      this.#saveSettings();
    });

    const velocityToggle = view.querySelector("#velocity-toggle");
    velocityToggle.checked = this.settings.velocityByTouch;
    velocityToggle.addEventListener("change", () => {
      this.settings.velocityByTouch = velocityToggle.checked;
      this.#saveSettings();
    });

    const labelsSelect = view.querySelector("#labels-select");
    labelsSelect.value = this.settings.labels;
    labelsSelect.addEventListener("change", () => {
      this.settings.labels = labelsSelect.value;
      this.keyboard.setLabelMode(this.settings.labels);
      this.#saveSettings();
    });

    const shortcutsToggle = view.querySelector("#shortcuts-toggle");
    shortcutsToggle.checked = this.settings.shortcuts;
    shortcutsToggle.addEventListener("change", () => {
      this.settings.shortcuts = shortcutsToggle.checked;
      this.keyboard.setShortcutHints(this.settings.shortcuts);
      this.#saveSettings();
    });
    this.keyboard.setShortcutHints(this.settings.shortcuts);

    const keyColorsToggle = view.querySelector("#keycolors-toggle");
    keyColorsToggle.checked = this.settings.keyColors;
    keyColorsToggle.addEventListener("change", () => {
      this.settings.keyColors = keyColorsToggle.checked;
      this.keyboard.setKeyColors(this.settings.keyColors);
      this.#saveSettings();
    });
    this.keyboard.setKeyColors(this.settings.keyColors);

    const fiveFingerToggle = view.querySelector("#fivefinger-toggle");
    fiveFingerToggle.checked = this.settings.fiveFinger;
    fiveFingerToggle.addEventListener("change", () => {
      this.settings.fiveFinger = fiveFingerToggle.checked;
      this.keyboard.setFiveFinger(this.settings.fiveFinger);
      this.#saveSettings();
    });
    this.keyboard.setFiveFinger(this.settings.fiveFinger);

    const middleCToggle = view.querySelector("#middlec-toggle");
    middleCToggle.checked = this.settings.middleC;
    middleCToggle.addEventListener("change", () => {
      this.settings.middleC = middleCToggle.checked;
      this.keyboard.setMiddleCMarker(this.settings.middleC);
      this.#saveSettings();
    });
    this.keyboard.setMiddleCMarker(this.settings.middleC);

    const langSelect = view.querySelector("#lang-select");
    langSelect.addEventListener("change", () => {
      this.onLanguageChange?.(langSelect.value);
    });

    const advancedToggle = view.querySelector("#advanced-toggle");
    const advancedBody = view.querySelector("#advanced-body");
    advancedToggle.addEventListener("click", () => {
      advancedToggle.classList.toggle("open");
      advancedBody.classList.toggle("open");
      this.#updateLatencyReadout();
    });
  }

  // ---------- audio ----------

  #initAudio() {
    setMasterVolume(this.settings.volume);
    this.piano?.dispose();
    this.audioReady = false;
    this.onAudioState?.(false);
    this.loadFailed = false;
    this.startBtn.disabled = true;
    this.startBtn.textContent = t('startPlaying');
    this.progressFill.style.width = '0%';
    this.loadingCount.textContent = '';
    const piano = this.piano = createPiano({
      onLoadProgress: ({ loaded, total }) => {
        if (this.piano !== piano) return;
        this.progressFill.style.width = `${total ? (loaded / total) * 100 : 0}%`;
        this.loadingCount.textContent = t('samplesReady', loaded, total);
      },
    });
    setReverbMix(piano, this.settings.reverb);
    piano.load.then(() => {
      if (this.piano !== piano) return;
      this.audioReady = true;
      this.onAudioState?.(true);
      this.startBtn.disabled = false;
      this.loadingEl.classList.add('hidden');
    }).catch(() => {
      if (this.piano !== piano) return;
      this.loadFailed = true;
      this.loadingCount.textContent = t('loadSoundsFailed');
      this.startBtn.textContent = t('retrySounds');
      this.startBtn.disabled = false;
    });
  }

  previewNote(midi) {
    if (!this.audioReady) return () => {};
    unlockAudio();
    return this.piano.start({ note: midi, velocity: 86 });
  }

  #noteOn(midi, velocity) {
    if (!this.audioReady) return;
    unlockAudio();
    markTouch();
    const v = this.settings.velocityByTouch ? velocity : 96;
    const stop = this.piano.start({ note: midi, velocity: v });
    this.heldNotes.set(midi, stop);
    this.#updateLatencyReadoutSoon();
  }

  #noteOff(midi) {
    const stop = this.heldNotes.get(midi);
    if (!stop) return;
    this.heldNotes.delete(midi);
    if (this.sustain) {
      this.sustainedNotes.set(midi, stop);
    } else {
      stop();
    }
  }

  #setSustain(on) {
    this.sustain = on;
    this.sustainBtn.classList.toggle("on", on);
    if (!on) {
      for (const stop of this.sustainedNotes.values()) stop();
      this.sustainedNotes.clear();
    }
  }

  #updateLatencyReadoutSoon() {
    // onStart fires in the same tick; give it a moment before reading.
    clearTimeout(this._latencyTimer);
    this._latencyTimer = setTimeout(() => this.#updateLatencyReadout(), 150);
  }

  #updateLatencyReadout() {
    if (!this.latencyReadout) return;
    const { baseLatencyMs, outputLatencyMs, touchToStartMs } = getLatencyInfo();
    this.latencyReadout.textContent =
      baseLatencyMs == null ? t("latencyNotMeasured") : t("latencyValue", baseLatencyMs, outputLatencyMs, touchToStartMs);
  }

  /** Remove window-level listeners when switching tabs. */
  destroy() {
    clearTimeout(this._latencyTimer);
    document.removeEventListener("pointerdown", this._onDocPointerDown);
    this.piano?.dispose();
    this.piano = null;
    this.heldNotes.clear();
    this.sustainedNotes.clear();
    window.removeEventListener("keydown", this._onSpaceDown);
    window.removeEventListener("keyup", this._onSpaceUp);
    this.keyboard?.destroy();
  }

  /** Expose measured latency for status reports. */
  getLatencyInfo() {
    return getLatencyInfo();
  }
}

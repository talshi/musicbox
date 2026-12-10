// MusicBox: visual kit backed by the same sound packs as the pad grid.
import { t } from "../i18n.js";
import { ICONS } from "../ui/icons.js";
import {
  setMasterVolume,
  unlockAudio,
  markTouch,
} from "../audio/engine.js";
import { SLOTS, PACKS, DEFAULT_PACK_ID, getPack, getHitVelocity } from "../pads/packs.js";
import { PIECES as KIT_PIECES, THEMES, renderKit } from "./kit-art.js";
import { PackLoader } from "../audio/pack-loader.js";
import { RecordBar } from "../ui/record-bar.js";

// Same key the pads view uses, so pack + volume follow the user across views.
const SETTINGS_KEY = "musicbox:pads-settings";

const DEFAULT_SETTINGS = {
  volume: 0.8,
  pack: DEFAULT_PACK_ID,
};

const THEME_KEY = 'musicbox:drum-theme';
const LAYOUT_KEY = 'musicbox:drum-layout';

function loadLayout() {
  try { return localStorage.getItem(LAYOUT_KEY) === 'right' ? 'right' : 'left'; }
  catch { return 'left'; }
}

function loadTheme() {
  try {
    return THEMES.find(theme => theme.id === localStorage.getItem(THEME_KEY))?.id ?? THEMES[0].id;
  } catch {
    return THEMES[0].id;
  }
}

const HAT_KEY = 'musicbox:drum-hat-lock';
const HAT_SHORTCUTS = { KeyA: 'hh-open', KeyV: 'hh-closed' };

function loadHatState() {
  try {
    const saved = localStorage.getItem(HAT_KEY);
    return saved === 'open' ? true : saved === 'closed' ? false : null;
  } catch { return null; }
}

const slotById = Object.fromEntries(SLOTS.map((s) => [s.id, s]));

export class DrumsView {
  constructor(container) {
    this.container = container;
    this.settings = this.#loadSettings();
    this.theme = loadTheme();
    this.layout = loadLayout();
    this.hatLock = loadHatState();
    this.hatPointers = new Set();
    this.hatKeys = new Set();
    this.hitTimers = new Map();
    this.expanded = false;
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
    view.className = "drums-view";
    const pieces = KIT_PIECES.map((p, i) => {
      const bounds = `--x:${(p.x - p.rx) / 10}%;--y:${(p.y - p.ry) / 6.25}%;--w:${2 * p.rx / 10}%;--h:${2 * p.ry / 6.25}%`;
      return `
        <button type="button" class="kit-piece${p.kind === 'bell' ? ' kit-piece-bell' : ''}"
                data-piece="${i}" style="${bounds}" data-slot="${p.slot}" aria-label="">
          <span class="kit-badge">${p.key}</span>
          <span class="kit-label" data-slot="${p.slot}"></span>
        </button>`;
    }).join("");
    view.innerHTML = `
      <div class="piano-toolbar">
        <button class="icon-btn" id="volume-btn" data-tooltip="">${ICONS.volume}</button>
        <div class="spacer"></div>
        <button type="button" class="icon-btn" id="kit-expand-btn" aria-pressed="false">${ICONS.expand}</button>
        <button type="button" class="icon-btn kit-settings-btn" id="settings-btn" aria-haspopup="dialog" data-tooltip="">${ICONS.settings}<span data-s="settingsTitle"></span></button>
      </div>
      <div class="volume-pop" id="volume-pop" hidden>
        <input type="range" id="volume-slider" min="0" max="1" step="0.01" />
      </div>
      <div class="kit-stage-wrap">
        <div class="kit-stage" id="kit-stage" dir="ltr"><div class="kit-art-host">${renderKit(this.theme)}</div>${pieces}
          <div class="kit-hat-controls">
            <button type="button" class="kit-hat-toggle" aria-pressed="false"><span class="kit-hat-lamp" aria-hidden="true"></span><span class="kit-hat-text"></span></button>
            <button type="button" class="kit-hat-lock" aria-pressed="false"></button>
          </div>
        </div>
      </div>
      <div class="kit-rotate-hint" data-s="rotateForDrums"></div>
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
            <label class="setting-name" for="kit-theme-select" data-s="settingKitTheme"></label>
            <select id="kit-theme-select"></select>
          </div>
          <div class="setting-row">
            <label class="setting-name" for="kit-layout-select" data-s="settingKitLayout"></label>
            <select id="kit-layout-select">
              <option value="left" data-s="kitLayoutLeft"></option>
              <option value="right" data-s="kitLayoutRight"></option>
            </select>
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
    this.view = view;
    this.expandBtn = view.querySelector("#kit-expand-btn");
    this.stage = view.querySelector("#kit-stage");
    this.art = view.querySelector(".kit-art-host");
    this.hatButton = this.stage.querySelector('.kit-hat-toggle');
    this.hatTarget = this.stage.querySelector('button[data-slot="hi-hat"]');
    this.hatLockButton = this.stage.querySelector('.kit-hat-lock');
    this.#bindHat();
    this.stage.classList.toggle('kit-mirrored', this.layout === 'right');
    this.layoutSelect = view.querySelector('#kit-layout-select');
    this.layoutSelect.value = this.layout;
    this.layoutSelect.addEventListener('change', () => {
      this.layout = this.layoutSelect.value;
      this.stage.classList.toggle('kit-mirrored', this.layout === 'right');
      try { localStorage.setItem(LAYOUT_KEY, this.layout); } catch { /* works for this visit */ }
    });
    this.themeSelect = view.querySelector("#kit-theme-select");
    for (const theme of THEMES) this.themeSelect.append(new Option('', theme.id));
    this.themeSelect.value = this.theme;
    this.themeSelect.addEventListener('change', () => {
      this.theme = this.themeSelect.value;
      this.art.innerHTML = renderKit(this.theme);
      try { localStorage.setItem(THEME_KEY, this.theme); } catch { /* still works for this visit */ }
    });

    for (const pack of PACKS) {
      const opt = document.createElement("option");
      opt.value = pack.id;
      this.packSelect.appendChild(opt);
    }
    this.packSelect.value = this.pack.id;

    this.stage.addEventListener("pointerdown", (e) => {
      const piece = e.target.closest(".kit-piece");
      if (!piece || e.button !== 0) return;
      e.preventDefault();
      this.#hit(piece);
    });

    // Pointer hits play on contact. Keyboard and assistive-technology clicks
    // (detail 0) provide the same action without doubling pointer triggers.
    this.stage.addEventListener('click', e => {
      const piece = e.target.closest('.kit-piece');
      if (piece && e.detail === 0) this.#hit(piece);
    });

    this.recordBar = new RecordBar(view.querySelector(".piano-toolbar"), {
      onPlaySlot: (slotIndex) => {
        const slot = SLOTS[slotIndex]?.id;
        const piece = this.#pieceForSlot(slot);
        if (piece) this.#hit(piece, slot);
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
    q("#settings-btn").setAttribute("aria-label", t("tooltipSettings"));
    this.packSelect.setAttribute("aria-label", t("settingPack"));
    q("#loading-title").textContent = t("loadingPack");
    this.startBtn.textContent = t(this.loadFailed ? "retrySounds" : "startPlaying");
    if (this.loadFailed) this.loadingCount.textContent = t("loadSoundsFailed");
    q("[data-i18n-title]").textContent = t("settingsTitle");
    for (const el of this.container.querySelectorAll("[data-s]")) {
      el.textContent = t(el.dataset.s);
    }
    this.#syncExpandButton();
    const lang = document.documentElement.lang;
    this.themeSelect.setAttribute('aria-label', t('settingKitTheme'));
    for (const option of this.themeSelect.options) {
      const theme = THEMES.find(item => item.id === option.value);
      option.textContent = lang === 'he' ? theme.he : theme.en;
    }
    q("#lang-select").value = lang;
    for (const opt of this.packSelect.options) {
      const pack = getPack(opt.value);
      opt.textContent = lang === "he" ? pack.he : pack.en;
    }
    for (const label of this.container.querySelectorAll(".kit-label")) {
      const slot = slotById[label.dataset.slot];
      if (slot) label.textContent = lang === "he" ? slot.he : slot.en;
    }
    this.#syncHat();
    for (const piece of this.container.querySelectorAll(".kit-piece:not([data-slot=hi-hat])")) {
      const label = piece.querySelector(".kit-label");
      piece.setAttribute("aria-label", label.textContent);
    }
  }

  get hatOpen() {
    return this.hatLock ?? (this.hatPointers.size > 0 || this.hatKeys.size > 0);
  }

  #bindHat() {
    const pedal = this.hatButton;
    pedal.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      this.hatPointers.add(e.pointerId);
      pedal.setPointerCapture(e.pointerId);
      this.#syncHat();
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      pedal.addEventListener(event, e => {
        if (this.hatPointers.delete(e.pointerId)) this.#syncHat();
      });
    }
    pedal.addEventListener('contextmenu', e => e.preventDefault());
    for (const event of ['keydown', 'keyup']) {
      pedal.addEventListener(event, e => {
        if (e.code !== 'Space' && e.code !== 'Enter') return;
        e.preventDefault();
        if (event === 'keydown') this.hatKeys.add(e.code);
        else this.hatKeys.delete(e.code);
        this.#syncHat();
      });
    }
    pedal.addEventListener('blur', () => {
      this.hatKeys.clear();
      this.#syncHat();
    });
    this._clearHatHold = () => {
      this.hatPointers.clear();
      this.hatKeys.clear();
      this.#syncHat();
    };
    window.addEventListener('blur', this._clearHatHold);
    const toggleLock = () => {
      this.hatLock = this.hatLock === null ? this.hatOpen : null;
      try {
        if (this.hatLock === null) localStorage.removeItem(HAT_KEY);
        else localStorage.setItem(HAT_KEY, this.hatLock ? 'open' : 'closed');
      } catch { /* works for this visit */ }
      this.#syncHat();
    };
    // Lock on touch contact so the current state is captured even if both
    // fingers lift together. The click path covers mouse and keyboard.
    this.hatLockButton.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') return;
      e.preventDefault();
      toggleLock();
    });
    this.hatLockButton.addEventListener('click', e => {
      if (e.pointerType !== 'touch') toggleLock();
    });
  }

  #syncHat() {
    const open = this.hatOpen;
    const locked = this.hatLock !== null;
    const state = t(open ? 'hatOpen' : 'hatClosed');
    this.stage.classList.toggle('kit-hat-open', open);
    this.hatButton.setAttribute('aria-pressed', String(open));
    this.hatButton.setAttribute('aria-label', t('hatHold'));
    this.hatButton.title = t('hatHold');
    this.hatButton.querySelector('.kit-hat-text').textContent = state;
    this.hatLockButton.setAttribute('aria-pressed', String(locked));
    this.hatLockButton.setAttribute('aria-label', t('hatLock'));
    this.hatLockButton.title = t(locked ? 'hatUnlock' : 'hatLock');
    this.hatLockButton.innerHTML = locked ? ICONS.lock : ICONS.unlock;
    this.hatTarget.querySelector('.kit-label').textContent = t('hatName');
    this.hatTarget.setAttribute('aria-label', `${t('hatName')} (${state})`);
  }

  #syncExpandButton() {
    const label = t(this.expanded ? 'exitExpandedDrums' : 'expandDrums');
    this.expandBtn.setAttribute('aria-label', label);
    this.expandBtn.setAttribute('aria-pressed', String(this.expanded));
    this.expandBtn.dataset.tooltip = label;
    this.expandBtn.innerHTML = this.expanded ? ICONS.collapse : ICONS.expand;
  }

  #setExpanded(expanded) {
    this.expanded = expanded;
    this.view.classList.toggle('kit-expanded', expanded);
    // Keep navigation out of the focus order while the fallback covers it.
    const nav = document.getElementById('side-nav');
    if (nav) nav.inert = expanded;
    this.#syncExpandButton();
  }

  #exitExpanded() {
    this.#setExpanded(false);
    if (document.fullscreenElement === this.view) document.exitFullscreen?.().catch(() => {});
  }

  #bindToolbar(view) {
    this.expandBtn.addEventListener('click', () => {
      if (this.expanded) {
        this.#exitExpanded();
        return;
      }
      this.#setExpanded(true);
      // The in-page mode is usable immediately and remains available on
      // browsers that do not support fullscreen on arbitrary elements.
      if (document.fullscreenEnabled && view.requestFullscreen) {
        view.requestFullscreen().then(() => {
          if (!this.expanded && document.fullscreenElement === view) {
            document.exitFullscreen?.().catch(() => {});
          }
        }).catch(() => {});
      }
    });
    this._onFullscreenChange = () => {
      if (document.fullscreenElement === view) this.hadNativeFullscreen = true;
      else if (this.hadNativeFullscreen) {
        this.hadNativeFullscreen = false;
        this.#setExpanded(false);
      }
    };
    document.addEventListener('fullscreenchange', this._onFullscreenChange);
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

  #pieceForSlot(slot) {
    if (!slot) return null;
    return slot === 'hh-open' || slot === 'hh-closed'
      ? this.hatTarget : this.stage.querySelector(`button[data-slot="${slot}"]`);
  }

  #hit(piece, slot = piece.dataset.slot) {
    const instrument = this.loader.current;
    if (!instrument) return;
    unlockAudio();
    markTouch();
    const playedSlot = slot === 'hi-hat' ? (this.hatOpen ? 'hh-open' : 'hh-closed') : slot;
    const sampleIndex = SLOTS.findIndex(s => s.id === playedSlot);
    if (sampleIndex < 0) return;
    this.recordBar.notifyHit(sampleIndex);
    const sample = this.pack.samples[sampleIndex];
    if (sample) instrument.start({ note: sample, velocity: getHitVelocity(this.pack, sampleIndex) });
    piece.classList.add("hit");
    clearTimeout(this.hitTimers.get(piece));
    this.hitTimers.set(piece, setTimeout(() => {
      piece.classList.remove('hit');
      this.hitTimers.delete(piece);
    }, 100));
  }

  #bindKeyboard() {
    this._onKeyDown = (event) => {
      if (event.key === 'Escape' && this.expanded && this.sheet.classList.contains('open')) {
        this.sheet.classList.remove('open');
        return;
      }
      if (event.key === 'Escape' && this.expanded) {
        this.#exitExpanded();
        this.expandBtn.focus();
        return;
      }
      if (event.repeat || event.target.matches("input, select, textarea")) return;
      const hat = HAT_SHORTCUTS[event.code];
      if (hat) {
        event.preventDefault();
        this.#hit(this.hatTarget, hat);
        return;
      }
      const index = KIT_PIECES.findIndex((p) => p.code === event.code);
      if (index === -1) return;
      event.preventDefault();
      const piece = this.stage.querySelector(`[data-piece="${index}"]`);
      if (piece) this.#hit(piece);
    };
    window.addEventListener("keydown", this._onKeyDown);
  }

  destroy() {
    if (this.expanded) this.#exitExpanded();
    document.removeEventListener('fullscreenchange', this._onFullscreenChange);
    window.removeEventListener('blur', this._clearHatHold);
    this.loader.clear();
    this.recordBar?.destroy();
    for (const timer of this.hitTimers.values()) clearTimeout(timer);
    this.hitTimers.clear();
    document.removeEventListener("pointerdown", this._onDocPointerDown);
    window.removeEventListener("keydown", this._onKeyDown);
  }
}

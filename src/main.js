// MusicBox — app entry: language, side navigation, tab routing.

import { t, getLanguage, setLanguage } from "./i18n.js";
import { ICONS } from "./ui/icons.js";
import { PianoView } from "./piano/piano-view.js";
import { PadsView } from "./pads/pads-view.js";
import { DrumsView } from "./drums/drums-view.js";
import { SongsView } from "./songs/songs-view.js";
import { LearnView } from "./learn/learn-view.js";
import { APP_VERSION } from "./version.js";
import { Metronome } from "./audio/metronome.js";

const TABS = [
  { id: "piano", icon: ICONS.piano, labelKey: "navPiano", enabled: true },
  { id: "pads", icon: ICONS.pads, labelKey: "navPads", enabled: true },
  { id: "drums", icon: ICONS.drums, labelKey: "navDrums", enabled: true },
  { id: "learn", icon: ICONS.learn, labelKey: "navLearn", enabled: true },
  { id: "songs", icon: ICONS.song, labelKey: "navSongs", enabled: true },
];

let activeTab = null;
let currentView = null;
const metronome = new Metronome();
let metroBtn = null;
let metroPop = null;
let tapTimes = [];

function buildNav() {
  const nav = document.getElementById("side-nav");
  nav.innerHTML = "";
  for (const tab of TABS) {
    const btn = document.createElement("button");
    btn.className = "nav-tab" + (tab.id === activeTab ? " active" : "");
    btn.disabled = !tab.enabled;
    btn.innerHTML = `${tab.icon}<span>${t(tab.labelKey)}</span>` + (tab.enabled ? "" : `<span class="soon">${t("comingSoon")}</span>`);
    if (tab.enabled) {
      btn.addEventListener("click", () => showTab(tab.id));
    }
    nav.appendChild(btn);
  }
  // Global metronome: lives outside the views so it keeps time across tabs.
  metroBtn = document.createElement("button");
  metroBtn.className = "nav-tab metro-btn" + (metronome.running ? " running" : "");
  metroBtn.innerHTML = `${ICONS.metronome}<span>${t("navMetronome")}</span>`;
  metroBtn.addEventListener("click", () => toggleMetroPop());
  nav.appendChild(metroBtn);

  // Always-visible version stamp, so the live version is never in doubt.
  const ver = document.createElement("span");
  ver.className = "nav-version";
  ver.textContent = APP_VERSION;
  nav.appendChild(ver);
}

function showTab(id) {
  // Tear down the previous view: its window-level listeners must not
  // outlive it, or keys would trigger notes on a hidden instrument.
  currentView?.destroy?.();
  activeTab = id;
  const main = document.getElementById("main");
  main.innerHTML = "";
  if (id === "piano") currentView = new PianoView(main);
  if (id === "pads") currentView = new PadsView(main);
  if (id === "drums") currentView = new DrumsView(main);
  if (id === "learn") currentView = new LearnView(main);
  if (id === "songs") currentView = new SongsView(main);
  if (currentView) currentView.onLanguageChange = applyLanguage;
  buildNav();
}

function applyLanguage(lang) {
  setLanguage(lang);
  buildNav();
  currentView?.applyStrings();
  applyMetroStrings();
}

// ---------- metronome popover ----------

function buildMetroPop() {
  metroPop = document.createElement("div");
  metroPop.className = "metro-pop";
  metroPop.hidden = true;
  metroPop.innerHTML = `
    <div class="metro-bpm-row">
      <input type="range" id="metro-bpm" min="40" max="240" step="1" />
      <span class="metro-bpm-val" id="metro-bpm-val"></span>
    </div>
    <div class="metro-actions">
      <button class="chip-btn" id="metro-tap"></button>
      <button class="primary-btn" id="metro-toggle"></button>
    </div>
  `;
  document.body.appendChild(metroPop);

  const slider = metroPop.querySelector("#metro-bpm");
  slider.value = String(metronome.bpm);
  slider.addEventListener("input", () => {
    metronome.setBpm(Number(slider.value));
    metroPop.querySelector("#metro-bpm-val").textContent = String(metronome.bpm);
  });

  metroPop.querySelector("#metro-tap").addEventListener("click", () => {
    const now = performance.now();
    tapTimes = tapTimes.filter((x) => now - x < 2000).concat(now).slice(-4);
    if (tapTimes.length >= 2) {
      const gaps = tapTimes.slice(1).map((x, i) => x - tapTimes[i]);
      const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      metronome.setBpm(Math.round(60000 / avg));
      slider.value = String(metronome.bpm);
      metroPop.querySelector("#metro-bpm-val").textContent = String(metronome.bpm);
    }
  });

  metroPop.querySelector("#metro-toggle").addEventListener("click", () => {
    if (metronome.running) metronome.stop();
    else metronome.start();
    syncMetroUI();
  });

  metronome.onBeat = (beatInBar, isDownbeat) => {
    if (!metroBtn) return;
    metroBtn.classList.remove("beat", "beat-accent");
    void metroBtn.offsetWidth;
    metroBtn.classList.add("beat");
    if (isDownbeat) metroBtn.classList.add("beat-accent");
  };
  applyMetroStrings();
  syncMetroUI();
}

function applyMetroStrings() {
  if (!metroPop) return;
  metroPop.querySelector("#metro-tap").textContent = t("metronomeTap");
  metroPop.querySelector("#metro-toggle").textContent = metronome.running
    ? t("metronomeStop")
    : t("metronomeStart");
  metroPop.querySelector("#metro-bpm-val").textContent = String(metronome.bpm);
}

function syncMetroUI() {
  metroBtn?.classList.toggle("running", metronome.running);
  applyMetroStrings();
}

function toggleMetroPop() {
  metroPop.hidden = !metroPop.hidden;
}

// Initial language (persisted; Hebrew by default).
setLanguage(getLanguage());
buildMetroPop();
showTab("piano");

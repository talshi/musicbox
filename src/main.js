// MusicBox — app entry: language, side navigation, tab routing.

import { t, getLanguage, setLanguage } from "./i18n.js";
import { ICONS } from "./ui/icons.js";
import { PianoView } from "./piano/piano-view.js";
import { PadsView } from "./pads/pads-view.js";
import { DrumsView } from "./drums/drums-view.js";
import { APP_VERSION } from "./version.js";

const TABS = [
  { id: "piano", icon: ICONS.piano, labelKey: "navPiano", enabled: true },
  { id: "pads", icon: ICONS.pads, labelKey: "navPads", enabled: true },
  { id: "drums", icon: ICONS.drums, labelKey: "navDrums", enabled: true },
];

let activeTab = null;
let currentView = null;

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
  if (currentView) currentView.onLanguageChange = applyLanguage;
  buildNav();
}

function applyLanguage(lang) {
  setLanguage(lang);
  buildNav();
  currentView?.applyStrings();
}

// Initial language (persisted; Hebrew by default).
setLanguage(getLanguage());
showTab("piano");

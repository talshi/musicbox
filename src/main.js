// MusicBox — app entry: language, side navigation, tab routing.

import { t, getLanguage, setLanguage } from "./i18n.js";
import { ICONS } from "./ui/icons.js";
import { PianoView } from "./piano/piano-view.js";

const TABS = [
  { id: "piano", icon: ICONS.piano, labelKey: "navPiano", enabled: true },
  { id: "drums", icon: ICONS.drums, labelKey: "navDrums", enabled: false },
];

let activeTab = null;
let pianoView = null;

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
}

function showTab(id) {
  activeTab = id;
  const main = document.getElementById("main");
  main.innerHTML = "";
  if (id === "piano") {
    pianoView = new PianoView(main);
    pianoView.onLanguageChange = applyLanguage;
  }
  buildNav();
}

function applyLanguage(lang) {
  setLanguage(lang);
  buildNav();
  pianoView?.applyStrings();
}

// Initial language (persisted; Hebrew by default).
setLanguage(getLanguage());
showTab("piano");

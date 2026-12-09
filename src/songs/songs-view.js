// MusicBox — songs view: a static songbook, Tab4U style. A song list opens a
// song screen: chords sit above the exact lyric characters where they change,
// placed by measured text width (works for RTL Hebrew and LTR English in any
// font). Transpose shifts every chord; font size scales the sheet. Both
// persist per song in localStorage.

import { t, getLanguage } from "../i18n.js";
import { ICONS } from "../ui/icons.js";
import { SONGS } from "./songs-data.js";
import { parseLine, transposeLine } from "./chords.js";

const STATE_KEY = "musicbox:songs-state";
const FONT_SIZES = [13, 14, 15, 16, 18, 20, 22, 25];

// One shared canvas for text measurement.
const measurer = document.createElement("canvas").getContext("2d");

export class SongsView {
  constructor(container) {
    this.container = container;
    this.state = this.#loadState();
    this.song = null; // null = list screen
    this.#build();
  }

  #loadState() {
    try {
      return { transposes: {}, fontStep: 3, ...JSON.parse(localStorage.getItem(STATE_KEY) ?? "{}") };
    } catch {
      return { transposes: {}, fontStep: 3 };
    }
  }

  #saveState() {
    localStorage.setItem(STATE_KEY, JSON.stringify(this.state));
  }

  #build() {
    this.container.innerHTML = "";
    const view = document.createElement("section");
    view.className = "songs-view";
    view.innerHTML = `
      <div class="piano-toolbar">
        <button class="icon-btn" id="back-btn" hidden>${ICONS.back}</button>
        <div class="spacer"></div>
        <div class="song-controls" id="song-controls" hidden>
          <button class="icon-btn" id="font-down" data-tooltip="">A−</button>
          <button class="icon-btn" id="font-up" data-tooltip="">A+</button>
          <button class="chip-btn" id="transpose-down">♭−</button>
          <span class="transpose-val" id="transpose-val">0</span>
          <button class="chip-btn" id="transpose-up">+♯</button>
        </div>
      </div>
      <div class="song-list" id="song-list"></div>
      <div class="song-sheet" id="song-sheet" hidden>
        <h1 class="song-title" id="song-title"></h1>
        <div class="song-artist" id="song-artist"></div>
        <div class="song-body" id="song-body"></div>
      </div>
    `;
    this.container.appendChild(view);

    this.backBtn = view.querySelector("#back-btn");
    this.controls = view.querySelector("#song-controls");
    this.listEl = view.querySelector("#song-list");
    this.sheetEl = view.querySelector("#song-sheet");
    this.transposeVal = view.querySelector("#transpose-val");

    this.backBtn.addEventListener("click", () => this.#showList());
    view.querySelector("#font-down").addEventListener("click", () => this.#setFontStep(this.state.fontStep - 1));
    view.querySelector("#font-up").addEventListener("click", () => this.#setFontStep(this.state.fontStep + 1));
    view.querySelector("#transpose-down").addEventListener("click", () => this.#transposeBy(-1));
    view.querySelector("#transpose-up").addEventListener("click", () => this.#transposeBy(1));

    this.applyStrings();
    this.#renderList();
  }

  applyStrings() {
    this.backBtn.dataset.tooltip = t("songsBack");
    this.container.querySelector("#font-down").dataset.tooltip = t("songsFontDown");
    this.container.querySelector("#font-up").dataset.tooltip = t("songsFontUp");
    if (!this.song) this.#renderList();
    else this.#renderSheet();
  }

  // ---------- list ----------

  #renderList() {
    this.listEl.innerHTML = "";
    for (const song of SONGS) {
      const card = document.createElement("button");
      card.className = "song-card";
      card.dir = song.lang === "he" ? "rtl" : "ltr";
      card.innerHTML = `<span class="song-card-title">${song.title}</span><span class="song-card-artist">${song.artist}</span>`;
      card.addEventListener("click", () => this.#showSong(song));
      this.listEl.appendChild(card);
    }
  }

  // ---------- song ----------

  #showSong(song) {
    this.song = song;
    this.listEl.hidden = true;
    this.sheetEl.hidden = false;
    this.backBtn.hidden = false;
    this.controls.hidden = false;
    this.#renderSheet();
  }

  #showList() {
    this.song = null;
    this.sheetEl.hidden = true;
    this.listEl.hidden = false;
    this.backBtn.hidden = true;
    this.controls.hidden = true;
    this.#renderList();
  }

  #transposeBy(delta) {
    const id = this.song.id;
    const next = (this.state.transposes[id] ?? 0) + delta;
    this.state.transposes[id] = next;
    this.#saveState();
    this.#renderSheet();
  }

  #setFontStep(step) {
    this.state.fontStep = Math.max(0, Math.min(FONT_SIZES.length - 1, step));
    this.#saveState();
    this.#renderSheet();
  }

  #renderSheet() {
    const song = this.song;
    const offset = this.state.transposes[song.id] ?? 0;
    const fontSize = FONT_SIZES[this.state.fontStep];
    this.transposeVal.textContent = offset > 0 ? `+${offset}` : String(offset);
    this.container.querySelector("#song-title").textContent = song.title;
    this.container.querySelector("#song-artist").textContent = song.artist;

    const body = this.container.querySelector("#song-body");
    body.innerHTML = "";
    body.dir = song.lang === "he" ? "rtl" : "ltr";
    body.style.fontSize = `${fontSize}px`;

    for (const section of song.sections) {
      const sec = document.createElement("div");
      sec.className = "song-section";
      if (section.name) {
        const h = document.createElement("div");
        h.className = "song-section-name";
        h.textContent = section.name;
        sec.appendChild(h);
      }
      for (const rawLine of section.lines) {
        sec.appendChild(this.#renderLine(transposeLine(rawLine, offset), fontSize));
      }
      body.appendChild(sec);
    }
  }

  // Chords sit above the lyric at the measured width of the text before
  // them — no monospace or bidi assumptions.
  #renderLine(rawLine, fontSize) {
    const { lyric, chords } = parseLine(rawLine);
    const line = document.createElement("div");
    line.className = "song-line";
    const chordsRow = document.createElement("div");
    chordsRow.className = "song-chords-row";
    const lyricsRow = document.createElement("div");
    lyricsRow.className = "song-lyrics-row";
    lyricsRow.textContent = lyric;
    line.appendChild(chordsRow);
    line.appendChild(lyricsRow);

    // lyricsRow is still detached, so its computed style is empty; the
    // sheet inherits the app font, so measure with that at this size.
    measurer.font = `${fontSize}px ${getComputedStyle(document.body).fontFamily}`;
    for (const { pos, chord } of chords) {
      const w = measurer.measureText(lyric.slice(0, pos)).width;
      const span = document.createElement("span");
      span.className = "song-chord";
      span.textContent = chord;
      span.style.insetInlineStart = `${w}px`;
      chordsRow.appendChild(span);
    }
    return line;
  }

  destroy() {}
}

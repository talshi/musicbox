// MusicBox — songs view: a static songbook (Tab4U style) plus a personal
// editor. Built-in songs are public domain only; personal songs are pasted
// by the user and stored on his device (localStorage), never in the repo.
//
// Editor model per lyric line: { lyric, chords: [{pos, chord}] } — chords
// anchored to character indexes. The textarea edits clean lyric text; the
// live preview below renders the real sheet with clickable words, and
// clicking a word attaches/edits/removes the chord above it. Text edits keep
// anchors by index (clamped to the new line length). On save, lines are
// serialized back to the "[Am]word" marker form the renderer parses.

import { t } from "../i18n.js";
import { ICONS } from "../ui/icons.js";
import { SONGS } from "./songs-data.js";
import { POPULAR_TITLES } from "./popular-titles.js";
import { loadCustomSongs, saveCustomSong, saveCustomSongsBulk, deleteCustomSong } from "./custom-songs.js";
import { parseLine, transposeLine } from "./chords.js";
import { parsePasteText, serializeLine } from "./chord-import.js";
import { PdfImportDialog } from "./pdf-import.js";

const STATE_KEY = "musicbox:songs-state";
const FONT_SIZES = [13, 14, 15, 16, 18, 20, 22, 25];

const measurer = document.createElement("canvas").getContext("2d");



export class SongsView {
  constructor(container) {
    this.container = container;
    this.state = this.#loadState();
    this.screen = "list"; // list | sheet | editor
    this.song = null;
    this.editor = null; // {songId, lines:[{lyric,chords}], dir}
    this.libQuery = "";
    this.libSort = "recent"; // recent | title | artist
    this.libFilter = "all"; // all | he | en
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

  #allSongs() {
    return [...loadCustomSongs(), ...SONGS];
  }

  #build() {
    this.container.innerHTML = "";
    const view = document.createElement("section");
    view.className = "songs-view";
    view.addEventListener("scroll", () => {
      if (this.screen !== "list" || !this.libRows || this.libShown >= this.libRows.length) return;
      if (view.scrollTop + view.clientHeight > view.scrollHeight - 600) this.#appendLibChunk();
    });
    view.innerHTML = `
      <div class="piano-toolbar">
        <button class="icon-btn" id="back-btn" hidden>${ICONS.back}</button>
        <div class="spacer"></div>
        <button class="chip-btn" id="add-song-btn"></button>
        <div class="song-controls" id="song-controls" hidden>
          <button class="icon-btn" id="font-down" data-tooltip="">A−</button>
          <button class="icon-btn" id="font-up" data-tooltip="">A+</button>
          <button class="chip-btn" id="transpose-down">♭−</button>
          <span class="transpose-val" id="transpose-val">0</span>
          <button class="chip-btn" id="transpose-up">+♯</button>
        </div>
      </div>
      <div class="import-bar" id="import-bar">
        <button class="chip-btn" id="import-pdf-btn"></button>
        <button class="chip-btn" id="smart-paste-btn"></button>
        <span class="spacer"></span>
        <button class="chip-btn" id="export-btn"></button>
        <button class="chip-btn" id="import-file-btn"></button>
        <input type="file" id="import-file-input" accept=".json,application/json" hidden />
      </div>
      <div class="song-list" id="song-list"></div>
      <div class="song-sheet" id="song-sheet" hidden>
        <h1 class="song-title" id="song-title"></h1>
        <div class="song-artist" id="song-artist"></div>
        <div class="song-body" id="song-body"></div>
      </div>
      <div class="song-editor" id="song-editor" hidden>
        <div class="editor-row">
          <input type="text" id="ed-title" class="editor-input" />
          <input type="text" id="ed-artist" class="editor-input" />
          <select id="ed-dir" class="editor-input">
            <option value="he">עברית</option>
            <option value="en">English</option>
          </select>
        </div>
        <div class="editor-hint" id="ed-hint"></div>
        <div class="editor-import-stats" id="ed-import-stats" hidden></div>
        <textarea id="ed-lyrics" rows="6" spellcheck="false"></textarea>
        <div class="editor-preview" id="ed-preview"></div>
        <div class="editor-actions">
          <button class="primary-btn" id="ed-save"></button>
        </div>
      </div>
      <div class="chord-pop" id="chord-pop" hidden>
        <input type="text" id="chord-input" autocomplete="off" autocapitalize="none" spellcheck="false" />
        <button class="chip-btn" id="chord-apply">✓</button>
        <button class="chip-btn" id="chord-remove">✕</button>
      </div>
    `;
    this.container.appendChild(view);

    this.backBtn = view.querySelector("#back-btn");
    this.controls = view.querySelector("#song-controls");
    this.addBtn = view.querySelector("#add-song-btn");
    this.listEl = view.querySelector("#song-list");
    this.sheetEl = view.querySelector("#song-sheet");
    this.editorEl = view.querySelector("#song-editor");
    this.transposeVal = view.querySelector("#transpose-val");
    this.chordPop = view.querySelector("#chord-pop");
    this.chordInput = view.querySelector("#chord-input");

    this.backBtn.addEventListener("click", () => this.#showList());
    this.addBtn.addEventListener("click", () => this.#showEditor());
    view.querySelector("#font-down").addEventListener("click", () => this.#setFontStep(this.state.fontStep - 1));
    view.querySelector("#font-up").addEventListener("click", () => this.#setFontStep(this.state.fontStep + 1));
    view.querySelector("#transpose-down").addEventListener("click", () => this.#transposeBy(-1));
    view.querySelector("#transpose-up").addEventListener("click", () => this.#transposeBy(1));

    view.querySelector("#ed-lyrics").addEventListener("input", (e) => this.#onLyricsInput(e.target.value));
    view.querySelector("#ed-dir").addEventListener("change", () => {
      this.dirTouched = true;
      this.#syncEditorDir();
      this.#renderPreview();
    });
    view.querySelector("#ed-save").addEventListener("click", () => this.#saveEditor());
    view.querySelector("#import-pdf-btn").addEventListener("click", () =>
      new PdfImportDialog((r) => this.#showImported(r), (songs, skipped) => this.#bulkImported(songs, skipped)).open()
    );
    view.querySelector("#smart-paste-btn").addEventListener("click", () => this.#openPasteDialog());
    view.querySelector("#export-btn").addEventListener("click", () => this.#exportSongs());
    const importFileInput = view.querySelector("#import-file-input");
    view.querySelector("#import-file-btn").addEventListener("click", () => importFileInput.click());
    importFileInput.addEventListener("change", () => {
      if (importFileInput.files[0]) this.#importSongs(importFileInput.files[0]);
      importFileInput.value = "";
    });
    view.querySelector("#chord-apply").addEventListener("click", () => this.#applyChord());
    view.querySelector("#chord-remove").addEventListener("click", () => this.#removeChord());
    this.chordInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") this.#applyChord();
      if (e.key === "Escape") this.#closeChordPop();
    });

    this.applyStrings();
    this.#renderList();
  }

  applyStrings() {
    this.backBtn.dataset.tooltip = t("songsBack");
    this.addBtn.textContent = t("songsAdd");
    this.container.querySelector("#font-down").dataset.tooltip = t("songsFontDown");
    this.container.querySelector("#font-up").dataset.tooltip = t("songsFontUp");
    this.container.querySelector("#ed-title").placeholder = t("editorTitle");
    this.container.querySelector("#ed-artist").placeholder = t("editorArtist");
    this.container.querySelector("#ed-hint").textContent = t("editorHint");
    this.container.querySelector("#ed-lyrics").placeholder = t("editorLyricsHint");
    this.container.querySelector("#ed-save").textContent = t("editorSave");
    this.chordInput.placeholder = t("editorChordPlaceholder");
    this.container.querySelector("#import-pdf-btn").textContent = t("songsImportPdf");
    this.container.querySelector("#smart-paste-btn").textContent = t("songsSmartPaste");
    this.container.querySelector("#export-btn").textContent = t("songsExport");
    this.container.querySelector("#import-file-btn").textContent = t("songsImportFile");
    if (this.screen === "list") this.#renderList();
    else if (this.screen === "sheet") this.#renderSheet();
  }

  // ---------- screens ----------

  #setScreen(name) {
    this.screen = name;
    this.listEl.hidden = name !== "list";
    this.sheetEl.hidden = name !== "sheet";
    this.editorEl.hidden = name !== "editor";
    this.container.querySelector("#import-bar").hidden = name !== "list";
    this.backBtn.hidden = name === "list";
    this.controls.hidden = name !== "sheet";
    this.addBtn.hidden = name !== "list";
    this.#closeChordPop();
  }

  // ---------- list ----------

  #renderList() {
    this.listEl.innerHTML = "";
    if (this.bulkNotice) {
      const note = document.createElement("div");
      note.className = "bulk-notice";
      note.textContent = this.bulkNotice;
      this.listEl.appendChild(note);
      this.bulkNotice = null;
    }
    const custom = loadCustomSongs();

    if (custom.length > 0) {
      this.listEl.appendChild(this.#sectionHeader(t("songsPersonalCount", custom.length)));
      const controls = document.createElement("div");
      controls.className = "lib-controls";
      controls.innerHTML = `
        <input type="search" id="lib-search" class="editor-input" placeholder="${t("libSearch")}" value="${escapeHtml(this.libQuery)}" />
        <select id="lib-sort" class="editor-input">
          <option value="recent">${t("libSortRecent")}</option>
          <option value="title">${t("libSortTitle")}</option>
          <option value="artist">${t("libSortArtist")}</option>
        </select>
        <select id="lib-filter" class="editor-input">
          <option value="all">${t("libFilterAll")}</option>
          <option value="he">עברית</option>
          <option value="en">English</option>
        </select>`;
      controls.querySelector("#lib-sort").value = this.libSort;
      controls.querySelector("#lib-filter").value = this.libFilter;
      controls.querySelector("#lib-search").addEventListener("input", (e) => {
        this.libQuery = e.target.value;
        this.#renderLibRows();
      });
      controls.querySelector("#lib-sort").addEventListener("change", (e) => {
        this.libSort = e.target.value;
        this.#renderLibRows();
      });
      controls.querySelector("#lib-filter").addEventListener("change", (e) => {
        this.libFilter = e.target.value;
        this.#renderLibRows();
      });
      this.listEl.appendChild(controls);
      this.libRowsEl = document.createElement("div");
      this.libRowsEl.className = "lib-rows";
      this.listEl.appendChild(this.libRowsEl);
      this.#renderLibRows();
    }

    this.listEl.appendChild(this.#sectionHeader(t("songsBuiltIn")));
    const built = document.createElement("div");
    built.className = "lib-rows";
    for (const song of SONGS) {
      built.appendChild(this.#rowFor({ title: song.title, artist: song.artist, lang: song.lang, onOpen: () => this.#showSong(song) }));
    }
    this.listEl.appendChild(built);

    this.listEl.appendChild(this.#sectionHeader(t("songsPopular"), t("songsPopularHint")));
    const pop = document.createElement("div");
    pop.className = "lib-rows";
    for (const item of POPULAR_TITLES) {
      pop.appendChild(
        this.#rowFor({
          title: item.title,
          artist: item.artist,
          lang: item.lang,
          actLabel: "＋",
          onAction: () => this.#showEditor(null, item),
          onOpen: () => this.#showEditor(null, item),
        })
      );
    }
    this.listEl.appendChild(pop);
  }

  // one simple row, same style as the personal library — no cards anywhere
  #rowFor({ title, artist, lang, actLabel = null, onAction = null, onOpen }) {
    const row = document.createElement("div");
    row.className = "song-row";
    row.dir = lang === "he" ? "rtl" : "ltr";
    row.innerHTML = `
      <span class="song-row-title">${escapeHtml(title)}</span>
      <span class="song-row-artist">${escapeHtml(artist ?? "")}</span>
      <span class="spacer"></span>
      ${actLabel ? `<button class="chip-btn song-row-act" data-act="go" aria-label="${escapeHtml(title)}">${actLabel}</button>` : ""}`;
    row.addEventListener("click", (e) => {
      if (e.target.closest("[data-act]")) { onAction?.(); return; }
      onOpen();
    });
    return row;
  }

  // a song's language comes from its lyrics, not a stored flag (early bulk
  // imports stored "he" for every song)
  #langOf(song) {
    const sample = song.title + " " + (song.sections?.[0]?.lines ?? []).slice(0, 10).join(" ");
    return /[\u0590-\u05FF]/.test(sample) ? "he" : "en";
  }

  #filteredLib() {
    const q = this.libQuery.trim().toLowerCase();
    let rows = loadCustomSongs();
    if (this.libFilter !== "all") rows = rows.filter((s) => this.#langOf(s) === this.libFilter);
    if (q) rows = rows.filter((s) => `${s.title} ${s.artist ?? ""}`.toLowerCase().includes(q));
    if (this.libSort === "title") rows = [...rows].sort((a, b) => a.title.localeCompare(b.title, "he"));
    else if (this.libSort === "artist")
      rows = [...rows].sort((a, b) => (a.artist ?? "").localeCompare(b.artist ?? "", "he") || a.title.localeCompare(b.title, "he"));
    // "recent" keeps storage order (newest first)
    return rows;
  }

  #renderLibRows() {
    if (!this.libRowsEl) return;
    this.libRows = this.#filteredLib();
    this.libShown = 0;
    this.libRowsEl.innerHTML = "";
    this.#appendLibChunk();
  }

  #appendLibChunk() {
    if (!this.libRowsEl || !this.libRows) return;
    const CHUNK = 120;
    const slice = this.libRows.slice(this.libShown, this.libShown + CHUNK);
    const frag = document.createDocumentFragment();
    for (const song of slice) {
      const row = document.createElement("div");
      row.className = "song-row";
      row.dir = this.#langOf(song) === "he" ? "rtl" : "ltr";
      row.innerHTML = `
        <span class="song-row-title">${escapeHtml(song.title)}</span>
        <span class="song-row-artist">${escapeHtml(song.artist ?? "")}</span>
        <span class="spacer"></span>
        <button class="chip-btn song-row-act" data-act="edit">${t("editorEdit")}</button>
        <button class="chip-btn song-row-act" data-act="delete">${t("editorDelete")}</button>`;
      row.addEventListener("click", (e) => {
        const act = e.target.closest("[data-act]")?.dataset.act;
        if (act === "edit") this.#showEditor(song);
        else if (act === "delete") {
          if (confirm(t("editorConfirmDelete", song.title))) {
            deleteCustomSong(song.id);
            this.#renderList();
          }
        } else this.#showSong(song);
      });
      frag.appendChild(row);
    }
    this.libRowsEl.appendChild(frag);
    this.libShown += slice.length;
  }

  #sectionHeader(text, hint = null) {
    const h = document.createElement("div");
    h.className = "song-list-header";
    h.innerHTML = hint ? `<span>${text}</span><span class="song-list-hint">${hint}</span>` : `<span>${text}</span>`;
    return h;
  }

  // ---------- sheet ----------

  #showSong(song) {
    this.song = song;
    this.#setScreen("sheet");
    this.#renderSheet();
  }

  #showList() {
    this.song = null;
    this.editor = null;
    this.#setScreen("list");
    this.#renderList();
  }

  #transposeBy(delta) {
    const id = this.song.id;
    this.state.transposes[id] = (this.state.transposes[id] ?? 0) + delta;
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
    return renderSheetLine(lyric, chords, fontSize);
  }

  // ---------- editor ----------

  #showEditor(song = null, prefill = null) {
    this.importStats = null;
    this.importUnanchored = [];
    this.pendingChord = null;
    this.container.querySelector("#ed-import-stats").hidden = true;
    const lines = song
      ? song.sections[0].lines.map((raw) => parseLine(raw))
      : [{ lyric: "", chords: [] }];
    this.editor = {
      songId: song?.id ?? null,
      lines,
    };
    this.dirTouched = !!(song || prefill); // fresh editor: direction follows the lyrics
    this.#setScreen("editor");
    const q = (s) => this.container.querySelector(s);
    q("#ed-title").value = song?.title ?? prefill?.title ?? "";
    q("#ed-artist").value = song?.artist ?? prefill?.artist ?? "";
    q("#ed-dir").value = song?.lang ?? prefill?.lang ?? getDirGuess(lines);
    q("#ed-lyrics").value = lines.map((l) => l.lyric).join("\n");
    this.#syncEditorDir();
    this.#renderPreview();
  }

  // ---------- import (PDF / smart paste) ----------

  #bulkImported(songs, skipped) {
    let added = 0;
    try {
      added = saveCustomSongsBulk(songs);
      this.bulkNotice = t("pdfBulkDone", added, skipped);
    } catch {
      this.bulkNotice = t("pdfBulkQuota");
    }
    this.#setScreen("list");
    this.#renderList();
  }

  #showImported(result) {
    this.editor = {
      songId: null,
      lines: result.lines.map((l) => ({ lyric: l.lyric, chords: l.chords.map((c) => ({ ...c })) })),
    };
    this.importStats = { ...result.stats };
    this.importUnanchored = [...result.unanchored];
    this.pendingChord = null;
    this.dirTouched = true;
    this.#setScreen("editor");
    const q = (s) => this.container.querySelector(s);
    q("#ed-title").value = result.title || "";
    q("#ed-artist").value = result.artist || "";
    q("#ed-dir").value = result.lines.some((l) => /[\u0590-\u05FF]/.test(l.lyric)) ? "he" : "en";
    q("#ed-lyrics").value = this.editor.lines.map((l) => l.lyric).join("\n");
    this.#syncEditorDir();
    this.#renderImportStats();
    this.#renderPreview();
  }

  // Stats banner + tray of chords the parser could not place. Picking a
  // chip arms it; the next word click places it there in one tap.
  #renderImportStats() {
    const el = this.container.querySelector("#ed-import-stats");
    if (!this.importStats) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.innerHTML = "";
    const { anchored } = this.importStats;
    const n = this.importUnanchored.length;
    const stat = document.createElement("div");
    stat.className = "import-stat-text";
    stat.textContent = t("importStats", anchored, anchored + n);
    el.appendChild(stat);
    if (n) {
      const label = document.createElement("div");
      label.className = "import-tray-label";
      label.textContent = t("importTray", n);
      el.appendChild(label);
      const tray = document.createElement("div");
      tray.className = "import-tray";
      this.importUnanchored.forEach((chord, i) => {
        const chip = document.createElement("button");
        chip.className = "chord-chip";
        chip.textContent = chord;
        chip.addEventListener("click", () => {
          this.pendingChord = this.pendingChord?.idx === i ? null : { chord, idx: i };
          tray.querySelectorAll(".chord-chip").forEach((c, j) =>
            c.classList.toggle("active", this.pendingChord?.idx === j)
          );
        });
        tray.appendChild(chip);
      });
      el.appendChild(tray);
    }
  }

  #openPasteDialog() {
    const overlay = document.createElement("div");
    overlay.className = "import-overlay";
    overlay.innerHTML = `
      <div class="import-dialog" dir="rtl">
        <div class="import-head">
          <span class="import-title">${t("pasteDialogTitle")}</span>
          <button class="icon-btn" id="paste-close">✕</button>
        </div>
        <div class="import-note">${t("pasteHint")}</div>
        <textarea id="paste-text" rows="10" spellcheck="false"></textarea>
        <div class="import-error" id="paste-warn" hidden></div>
        <div class="import-actions">
          <button class="primary-btn" id="paste-parse">${t("pasteParse")}</button>
          <button class="chip-btn" id="paste-cancel">${t("pasteCancel")}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const q = (s) => overlay.querySelector(s);
    const close = () => overlay.remove();
    q("#paste-close").addEventListener("click", close);
    q("#paste-cancel").addEventListener("click", close);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });
    let warned = false;
    q("#paste-parse").addEventListener("click", () => {
      const result = parsePasteText(q("#paste-text").value);
      if (!result.lines.length) return;
      if (result.degenerate && !warned) {
        warned = true;
        const warn = q("#paste-warn");
        warn.textContent = t("pasteDegenerate");
        warn.hidden = false;
        q("#paste-parse").textContent = t("pasteContinue");
        return;
      }
      close();
      this.#showImported(result);
    });
    q("#paste-text").focus();
  }

  // ---------- export / import file ----------

  #exportSongs() {
    const songs = loadCustomSongs();
    if (!songs.length) return;
    const payload = { app: "musicbox", kind: "custom-songs", version: 1, exportedAt: new Date().toISOString(), songs };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "musicbox-songs.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async #importSongs(file) {
    try {
      const data = JSON.parse(await file.text());
      const songs = Array.isArray(data) ? data : data.songs;
      if (!Array.isArray(songs)) throw new Error("bad file");
      let n = 0;
      for (const s of songs) {
        if (!s || typeof s.title !== "string" || !Array.isArray(s.sections)) continue;
        saveCustomSong({ ...s, id: typeof s.id === "string" ? s.id : `custom-${Date.now()}-${n}` });
        n++;
      }
      if (!n) throw new Error("no songs");
      this.#renderList();
    } catch {
      alert(t("importFileError"));
    }
  }

  // Keep the lyric textarea's direction aligned with the sheet direction.
  #syncEditorDir() {
    const dir = this.container.querySelector("#ed-dir").value;
    this.container.querySelector("#ed-lyrics").dir = dir === "he" ? "rtl" : "ltr";
  }

  #onLyricsInput(text) {
    const old = this.editor.lines;
    const texts = text.split("\n");
    this.editor.lines = texts.map((lyric, i) => {
      const prev = old[i];
      if (prev && prev.lyric === lyric) return prev;
      // Keep anchors that still land inside the edited line.
      const chords = (prev?.lyric === lyric ? prev.chords : prev?.chords ?? [])
        .filter((c) => c.pos <= lyric.length);
      return { lyric, chords };
    });
    // Until the user picks a direction himself, it follows the text.
    if (!this.dirTouched) {
      this.container.querySelector("#ed-dir").value = getDirGuess(this.editor.lines);
      this.#syncEditorDir();
    }
    this.#renderPreview();
  }

  #renderPreview() {
    const preview = this.container.querySelector("#ed-preview");
    const dir = this.container.querySelector("#ed-dir").value;
    preview.innerHTML = "";
    preview.dir = dir === "he" ? "rtl" : "ltr";
    const fontSize = FONT_SIZES[this.state.fontStep];
    preview.style.fontSize = `${fontSize}px`;
    this.editor.lines.forEach((line, lineIdx) => {
      const el = renderSheetLine(line.lyric, line.chords, fontSize, {
        onWordClick: (pos) => {
          // an armed tray chord lands on the next tapped word in one tap
          if (this.pendingChord) {
            const { chord, idx } = this.pendingChord;
            const chords = this.editor.lines[lineIdx].chords;
            const existing = chords.find((c) => c.pos === pos);
            if (existing) existing.chord = chord;
            else chords.push({ pos, chord });
            this.importUnanchored.splice(idx, 1);
            this.pendingChord = null;
            this.importStats.anchored++;
            this.#renderImportStats();
            this.#renderPreview();
            return;
          }
          this.#openChordPop(lineIdx, pos);
        },
      });
      preview.appendChild(el);
    });
  }

  #openChordPop(lineIdx, pos) {
    this.chordTarget = { lineIdx, pos };
    const existing = this.editor.lines[lineIdx].chords.find((c) => c.pos === pos);
    this.chordInput.value = existing?.chord ?? "";
    this.chordPop.hidden = false;
    this.container.querySelector("#chord-remove").disabled = !existing;
    this.chordInput.focus();
  }

  #closeChordPop() {
    this.chordPop.hidden = true;
    this.chordTarget = null;
  }

  #applyChord() {
    const chord = this.chordInput.value.trim();
    if (!chord || !this.chordTarget) return;
    const { lineIdx, pos } = this.chordTarget;
    const chords = this.editor.lines[lineIdx].chords;
    const existing = chords.find((c) => c.pos === pos);
    if (existing) existing.chord = chord;
    else chords.push({ pos, chord });
    this.#closeChordPop();
    this.#renderPreview();
  }

  #removeChord() {
    if (!this.chordTarget) return;
    const { lineIdx, pos } = this.chordTarget;
    const line = this.editor.lines[lineIdx];
    line.chords = line.chords.filter((c) => c.pos !== pos);
    this.#closeChordPop();
    this.#renderPreview();
  }

  #saveEditor() {
    const q = (s) => this.container.querySelector(s);
    const title = q("#ed-title").value.trim();
    if (!title) {
      q("#ed-title").focus();
      return;
    }
    const lines = this.editor.lines
      .filter((l) => l.lyric.trim() !== "" || l.chords.length > 0)
      .map(serializeLine);
    if (lines.length === 0) return;
    const song = {
      id: this.editor.songId ?? `custom-${Date.now()}`,
      lang: q("#ed-dir").value,
      title,
      artist: q("#ed-artist").value.trim() || t("songsPersonalTag"),
      sections: [{ lines }],
    };
    saveCustomSong(song);
    this.#showSong(song);
  }

  destroy() {}
}

// ---------- shared line rendering ----------

/**
 * Render one lyric line with its chords above it. With opts.onWordClick the
 * words become clickable (editor preview) and report their char index.
 */
function renderSheetLine(lyric, chords, fontSize, opts = {}) {
  const line = document.createElement("div");
  line.className = "song-line";
  const chordsRow = document.createElement("div");
  chordsRow.className = "song-chords-row";
  const lyricsRow = document.createElement("div");
  lyricsRow.className = "song-lyrics-row";

  measurer.font = `${fontSize}px ${getComputedStyle(document.body).fontFamily}`;
  for (const { pos, chord } of chords) {
    const w = measurer.measureText(lyric.slice(0, pos)).width;
    const span = document.createElement("span");
    span.className = "song-chord";
    span.textContent = chord;
    span.style.insetInlineStart = `${w}px`;
    chordsRow.appendChild(span);
  }

  if (opts.onWordClick) {
    // Wrap each word in a span that reports its start index.
    const re = /\S+/g;
    let m;
    let last = 0;
    while ((m = re.exec(lyric))) {
      if (m.index > last) lyricsRow.appendChild(document.createTextNode(lyric.slice(last, m.index)));
      const wordStart = m.index; // capture: m is null once the loop ends
      const w = document.createElement("span");
      w.className = "song-word";
      w.textContent = m[0];
      w.addEventListener("click", () => opts.onWordClick(wordStart));
      lyricsRow.appendChild(w);
      last = m.index + m[0].length;
    }
    if (last < lyric.length) lyricsRow.appendChild(document.createTextNode(lyric.slice(last)));
  } else {
    lyricsRow.textContent = lyric;
  }

  line.appendChild(chordsRow);
  line.appendChild(lyricsRow);
  return line;
}

function getDirGuess(lines) {
  const text = lines.map((l) => l.lyric).join("");
  return /[\u0590-\u05FF]/.test(text) ? "he" : "en";
}

function escapeHtml(s) {
  return s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
}

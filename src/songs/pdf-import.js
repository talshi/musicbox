// MusicBox — personal PDF import dialog. The user picks his own chord-book
// PDF (e.g. the guitar book he keeps on his device); the file is parsed
// LOCALLY in his browser with vendored pdf.js — it is never uploaded
// anywhere. First pass scans page headers into a searchable catalog
// (~7s for 1400 pages, with a progress bar); picking a song parses just its
// page(s) into the editor model via chord-import.js.

import * as pdfjs from "/musicbox/vendor/pdfjs/pdf.min.mjs";
import { t } from "../i18n.js";
import { APP_VERSION } from "../version.js";
import { pageHeader, parsePdfPage, serializeLine } from "./chord-import.js";

pdfjs.GlobalWorkerOptions.workerSrc = `/musicbox/vendor/pdfjs/pdf.worker.min.mjs?v=${APP_VERSION}`;

export class PdfImportDialog {
  constructor(onImport, onBulkImport) {
    this.onImport = onImport; // (result) => void — one song into the editor
    this.onBulkImport = onBulkImport; // (songs, skipped) => void — whole book into the library
    this.catalog = []; // {page, pages, title, artist, display}
  }

  open() {
    this.overlay = document.createElement("div");
    this.overlay.className = "import-overlay";
    this.overlay.innerHTML = `
      <div class="import-dialog" dir="rtl">
        <div class="import-head">
          <span class="import-title">${t("pdfDialogTitle")}</span>
          <button class="icon-btn" id="pdf-close" data-tooltip="${t("pasteCancel")}">✕</button>
        </div>
        <div class="import-note">${t("pdfNote")}</div>
        <div class="pdf-drop" id="pdf-drop">
          <span>${t("pdfDrop")}</span>
          <input type="file" id="pdf-file" accept="application/pdf,.pdf" hidden />
        </div>
        <div class="pdf-progress" id="pdf-progress" hidden>
          <div class="pdf-progress-bar" id="pdf-progress-bar"></div>
          <span class="pdf-progress-text" id="pdf-progress-text"></span>
        </div>
        <div class="pdf-picker" id="pdf-picker" hidden>
          <button class="primary-btn" id="pdf-import-all"></button>
          <input type="search" id="pdf-search" placeholder="${t("pdfSearchPlaceholder")}" />
          <div class="pdf-catalog" id="pdf-catalog"></div>
        </div>
        <div class="import-error" id="pdf-error" hidden></div>
      </div>`;
    document.body.appendChild(this.overlay);

    const q = (s) => this.overlay.querySelector(s);
    q("#pdf-close").addEventListener("click", () => this.close());
    this.overlay.addEventListener("click", (e) => {
      if (e.target === this.overlay) this.close();
    });
    const drop = q("#pdf-drop");
    const fileInput = q("#pdf-file");
    drop.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => fileInput.files[0] && this.#loadFile(fileInput.files[0]));
    drop.addEventListener("dragover", (e) => {
      e.preventDefault();
      drop.classList.add("drag");
    });
    drop.addEventListener("dragleave", () => drop.classList.remove("drag"));
    drop.addEventListener("drop", (e) => {
      e.preventDefault();
      drop.classList.remove("drag");
      const f = e.dataTransfer.files[0];
      if (f) this.#loadFile(f);
    });
    q("#pdf-search").addEventListener("input", (e) => this.#renderCatalog(e.target.value.trim()));
  }

  close() {
    this.overlay?.remove();
    this.overlay = null;
  }

  async #loadFile(file) {
    const q = (s) => this.overlay.querySelector(s);
    q("#pdf-error").hidden = true;
    q("#pdf-drop").hidden = true;
    q("#pdf-progress").hidden = false;
    const showError = (msg) => {
      q("#pdf-progress").hidden = true;
      q("#pdf-drop").hidden = false;
      const errEl = q("#pdf-error");
      errEl.textContent = msg;
      errEl.hidden = false;
    };
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      this.doc = await pdfjs.getDocument({ data }).promise;
    } catch (err) {
      console.warn("PDF open failed:", err);
      if (!this.overlay) return;
      showError(t(err?.name === "PasswordException" ? "pdfErrorPassword" : "pdfError"));
      return;
    }
    try {
      this.sawText = false;
      await this.#buildCatalog();
      if (!this.overlay) return; // closed mid-scan
      if (this.catalog.length) {
        q("#pdf-progress").hidden = true;
        q("#pdf-picker").hidden = false;
        q("#pdf-import-all").textContent = t("pdfImportAll", this.catalog.length);
        q("#pdf-import-all").addEventListener("click", () => this.#importAll());
        this.#renderCatalog("");
        q("#pdf-search").focus();
        return;
      }
      // no catalog: say exactly why, or fall back to single-song import
      if (!this.sawText) { showError(t("pdfErrorScanned")); return; }
      if (this.doc.numPages <= 10) {
        const merged = await this.#parseAllPages();
        if (!this.overlay) return;
        if (merged && merged.lines.length) { this.close(); this.onImport(merged); return; }
      }
      showError(t("pdfErrorStructure"));
    } catch (err) {
      console.warn("PDF import failed:", err);
      if (!this.overlay) return;
      showError(t("pdfError"));
    }
  }

  // whole file is one song with no recognizable header: parse every page
  // and merge into a single editor document
  async #parseAllPages() {
    const q = (s) => this.overlay?.querySelector(s);
    const bar = q("#pdf-progress-bar");
    const text = q("#pdf-progress-text");
    const n = this.doc.numPages;
    let merged = null;
    for (let p = 1; p <= n; p++) {
      if (!this.overlay) return null;
      const page = await this.doc.getPage(p);
      const tc = await page.getTextContent();
      const pageW = page.getViewport({ scale: 1 }).width;
      const r = parsePdfPage(tc.items, { pageW });
      if (!r.lines.length && !r.unanchored.length) continue;
      if (!merged) merged = r;
      else {
        merged.lines.push(...r.lines);
        merged.unanchored.push(...r.unanchored);
        merged.stats.anchored += r.stats.anchored;
        merged.stats.unanchored += r.stats.unanchored;
      }
      const pct = Math.round((p / n) * 100);
      if (bar) bar.style.width = `${pct}%`;
      if (text) text.textContent = t("pdfScanning", pct);
      await new Promise((r2) => setTimeout(r2));
    }
    return merged;
  }

  async #buildCatalog() {
    const q = (s) => this.overlay?.querySelector(s);
    const bar = q("#pdf-progress-bar");
    const text = q("#pdf-progress-text");
    const n = this.doc.numPages;
    this.catalog = [];
    for (let p = 1; p <= n; p++) {
      if (!this.overlay) return; // dialog closed
      const page = await this.doc.getPage(p);
      const tc = await page.getTextContent();
      if (tc.items.length) this.sawText = true;
      const pageW = page.getViewport({ scale: 1 }).width;
      const { twoUp, headers, contentHalves } = pageHeader(tc.items, pageW);
      if (!twoUp) {
        if (headers.length) {
          this.catalog.push({ page: p, pages: [{ p, half: null }], title: headers[0].title, artist: headers[0].artist });
        } else if (this.catalog.length) {
          this.catalog[this.catalog.length - 1].pages.push({ p, half: null }); // continuation page
        }
      } else {
        // two book-pages side by side: left first, each half is a song start
        // or a continuation of the previous song
        for (let half = 0; half < 2; half++) {
          const h = headers.find((x) => x.half === half);
          if (h) this.catalog.push({ page: p, pages: [{ p, half }], title: h.title, artist: h.artist });
          else if (contentHalves[half] && this.catalog.length) {
            this.catalog[this.catalog.length - 1].pages.push({ p, half });
          }
        }
      }
      if (p % 20 === 0 || p === n) {
        const pct = Math.round((p / n) * 100);
        if (bar) bar.style.width = `${pct}%`;
        if (text) text.textContent = t("pdfScanning", pct);
        await new Promise((r) => setTimeout(r)); // let the bar paint
      }
    }
  }

  #renderCatalog(query) {
    const q = (s) => this.overlay.querySelector(s);
    const box = q("#pdf-catalog");
    box.innerHTML = "";
    const norm = (s) => s.toLowerCase();
    const hits = query
      ? this.catalog.filter((c) => norm(`${c.title} ${c.artist}`).includes(norm(query)))
      : this.catalog;
    if (!hits.length) {
      box.innerHTML = `<div class="pdf-empty">${t("pdfNoResults")}</div>`;
      return;
    }
    const frag = document.createDocumentFragment();
    for (const c of hits.slice(0, 200)) {
      const row = document.createElement("button");
      row.className = "pdf-row";
      row.innerHTML = `<span class="pdf-row-title"></span><span class="pdf-row-artist"></span>`;
      row.querySelector(".pdf-row-title").textContent = c.title;
      row.querySelector(".pdf-row-artist").textContent = c.artist;
      row.addEventListener("click", () => this.#pick(c, row));
      frag.appendChild(row);
    }
    box.appendChild(frag);
  }

  async #importAll() {
    const q = (s) => this.overlay?.querySelector(s);
    q("#pdf-picker").hidden = true;
    q("#pdf-progress").hidden = false;
    const bar = q("#pdf-progress-bar");
    const text = q("#pdf-progress-text");
    const out = [];
    let skipped = 0;
    const n = this.catalog.length;
    for (let i = 0; i < n; i++) {
      if (!this.overlay) return; // closed mid-import
      const entry = this.catalog[i];
      try {
        const lines = [];
        for (const { p, half } of entry.pages) {
          const page = await this.doc.getPage(p);
          const tc = await page.getTextContent();
          const pageW = page.getViewport({ scale: 1 }).width;
          lines.push(...parsePdfPage(tc.items, { half, pageW }).lines);
        }
        const kept = lines.filter((l) => l.lyric.trim() !== "" || l.chords.length > 0);
        if (kept.length) {
          out.push({
            id: `custom-pdf-${entry.page}`,
            lang: /[\u0590-\u05FF]/.test(entry.title + " " + kept.slice(0, 10).map((l) => l.lyric).join(" ")) ? "he" : "en",
            title: entry.title,
            artist: entry.artist,
            sections: [{ lines: kept.map(serializeLine) }],
          });
        } else skipped++;
      } catch {
        skipped++;
      }
      if (i % 10 === 0 || i === n - 1) {
        const pct = Math.round(((i + 1) / n) * 100);
        if (bar) bar.style.width = `${pct}%`;
        if (text) text.textContent = t("pdfImporting", pct);
        await new Promise((r) => setTimeout(r)); // let the bar paint
      }
    }
    this.close();
    this.onBulkImport(out, skipped);
  }

  async #pick(entry, row) {
    row.classList.add("busy");
    try {
      const merged = { title: entry.title, artist: entry.artist, lines: [], unanchored: [], stats: { anchored: 0, unanchored: 0 } };
      for (const { p, half } of entry.pages) {
        const page = await this.doc.getPage(p);
        const tc = await page.getTextContent();
        const pageW = page.getViewport({ scale: 1 }).width;
        const r = parsePdfPage(tc.items, { half, pageW });
        merged.lines.push(...r.lines);
        merged.unanchored.push(...r.unanchored);
        merged.stats.anchored += r.stats.anchored;
        merged.stats.unanchored += r.stats.unanchored;
      }
      this.close();
      this.onImport({ ...merged, source: "pdf" });
    } catch (err) {
      console.warn("song parse failed:", err);
      row.classList.remove("busy");
    }
  }
}

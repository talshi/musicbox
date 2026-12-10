// MusicBox — record bar: record/stop/play plus a take picker, shared by the
// pads and kit toolbars. Recording captures hits through notifyHit(); playback
// replays them through the view's own hit path (sound + flash), so what you
// hear is exactly what the engine played. Timers are cancellable (stop, view
// switch) — a switched-away view cancels playback and drops an unfinished
// recording rather than playing into a dead view.

import { t } from "../i18n.js";
import { ICONS } from "./icons.js";
import { Recorder, loadTakes, saveTake } from "../audio/recorder.js";

export class RecordBar {
  /**
   * @param {HTMLElement} toolbar the view's .piano-toolbar (inserted before its spacer)
   * @param {{onPlaySlot: (slotIndex: number) => void}} handlers
   */
  constructor(toolbar, { onPlaySlot }) {
    this.onPlaySlot = onPlaySlot;
    this.recorder = new Recorder();
    this.takes = loadTakes();
    this.timers = [];
    this.state = "idle"; // idle | recording | playing

    this.el = document.createElement("div");
    this.el.className = "record-bar";
    this.el.dir = "ltr";
    this.el.innerHTML = `
      <button class="icon-btn" id="rec-btn">${ICONS.record}</button>
      <button class="icon-btn" id="play-btn" disabled>${ICONS.play}</button>
      <select class="take-select" id="take-select" hidden></select>
    `;
    toolbar.insertBefore(this.el, toolbar.querySelector(".spacer"));

    this.recBtn = this.el.querySelector("#rec-btn");
    this.playBtn = this.el.querySelector("#play-btn");
    this.takeSelect = this.el.querySelector("#take-select");

    this.recBtn.addEventListener("click", () => this.#toggleRecord());
    this.playBtn.addEventListener("click", () => this.#togglePlay());
    this.#renderTakes();
    this.applyStrings();
  }

  /** The view reports every audible hit here; ignored unless recording. */
  notifyHit(slotIndex) {
    this.recorder.record(slotIndex);
  }

  #toggleRecord() {
    if (this.state === "recording") {
      this.state = "idle";
      this.recBtn.classList.remove("recording");
      const take = this.recorder.stop();
      if (take) {
        this.takes = saveTake(take);
        this.#renderTakes(take.id);
      }
    } else if (this.state === "idle") {
      this.state = "recording";
      this.recorder.start();
      this.recBtn.classList.add("recording");
    }
    this.#syncButtons();
  }

  #togglePlay() {
    if (this.state === "playing") {
      this.#stopPlayback();
      return;
    }
    if (this.state !== "idle") return;
    const take = this.takes.find((tk) => String(tk.id) === this.takeSelect.value);
    if (!take) return;
    this.state = "playing";
    this.playBtn.innerHTML = ICONS.stop;
    this.#syncButtons();
    for (const event of take.events) {
      this.timers.push(setTimeout(() => this.onPlaySlot(event.slot), event.t));
    }
    this.timers.push(setTimeout(() => this.#stopPlayback(), take.durationMs + 150));
  }

  stopPlayback() {
    if (this.state === 'playing') this.#stopPlayback();
  }

  #stopPlayback() {
    for (const id of this.timers) clearTimeout(id);
    this.timers = [];
    this.state = "idle";
    this.playBtn.innerHTML = ICONS.play;
    this.#syncButtons();
  }

  #syncButtons() {
    this.playBtn.disabled = this.state === "recording" || this.takes.length === 0;
    this.recBtn.disabled = this.state === "playing";
    this.takeSelect.disabled = this.state !== "idle";
  }

  #renderTakes(selectId = null) {
    this.takeSelect.innerHTML = "";
    for (const take of this.takes) {
      const opt = document.createElement("option");
      opt.value = String(take.id);
      const time = new Date(take.id).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      opt.textContent = `${time} · ${take.events.length} ${t("takeHits")}`;
      this.takeSelect.appendChild(opt);
    }
    if (selectId != null) this.takeSelect.value = String(selectId);
    this.takeSelect.hidden = this.takes.length === 0;
    this.#syncButtons();
  }

  applyStrings() {
    this.recBtn.dataset.tooltip =
      this.state === "recording" ? t("tooltipStopRecording") : t("tooltipRecord");
    this.playBtn.dataset.tooltip =
      this.state === "playing" ? t("tooltipStopPlaying") : t("tooltipPlay");
    this.#renderTakes(this.takeSelect.value ? Number(this.takeSelect.value) : null);
  }

  destroy() {
    this.#stopPlayback();
    this.recorder.active = false;
  }
}

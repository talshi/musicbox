import { t, getLanguage } from '../i18n.js';
import { PianoView } from '../piano/piano-view.js';
import { Metronome } from '../audio/metronome.js';
import { LESSONS, NOTE_LABELS } from './lessons.js';
import { exportProgress, getAllLessons, importProgress, recordAttempt, saveLessonProgress } from './progress.js';

const MAX_BACKUP_BYTES = 8 * 1024 * 1024;
const clampCheckpoint = (lesson, saved) => Number.isInteger(saved?.index) && saved.index >= 0 && saved.index < lesson.notes.length ? saved.index : 0;
let saveQueue = Promise.resolve();

export class LearnView {
  constructor(container) {
    this.container = container;
    this.hints = { colors: false, fingers: false };
    this.progress = new Map();
    this.pulse = new Metronome();
    this.pulse.setBpm(60);
    this.screen = document.createElement('section');
    this.screen.className = 'learn-view';
    container.append(this.screen);
    this.#showList();
  }

  #onOutsideHelp;

  applyStrings() { /* Language is chosen in the existing instrument settings. */ }

  async #loadProgress() {
    await saveQueue;
    this.progress = new Map((await getAllLessons()).map(row => [row.lessonId, row]));
  }

  #status(key, element = this.status) {
    if (element?.isConnected) element.textContent = t(key);
  }

  async #showList(focus = false) {
    this.#closePractice();
    this.screen.innerHTML = `<div class="learn-list">
      <header class="learn-intro"><p class="learn-kicker">MUSICBOX / 01</p><h1>${t('learnHeading')}</h1><p>${t('learnIntro')}</p>
        <button type="button" class="primary-btn learn-continue" disabled>${t('learnContinue')}</button>
      </header>
      <ol class="learn-lessons"></ol>
      <div class="learn-backup"><span>${t('learnLocal')}</span><div>
        <button type="button" class="chip-btn learn-export">${t('learnExport')}</button>
        <button type="button" class="chip-btn learn-import">${t('learnImport')}</button>
        <input type="file" class="learn-file" accept=".json,application/json" hidden>
      </div></div><p class="learn-status" role="status"></p>
    </div>`;
    this.status = this.screen.querySelector('.learn-status');
    const list = this.screen.querySelector('.learn-lessons');
    const resume = this.screen.querySelector('.learn-continue');
    const file = this.screen.querySelector('.learn-file');
    const paint = () => {
      if (!list.isConnected) return;
      const checkpoint = LESSONS.filter(l => clampCheckpoint(l, this.progress.get(l.id)?.checkpoint) > 0)
        .sort((a,b) => this.progress.get(b.id).checkpoint.at - this.progress.get(a.id).checkpoint.at)[0];
      const next = checkpoint ?? LESSONS.find(l => this.progress.get(l.id)?.status !== 'completed') ?? LESSONS[0];
      resume.textContent = t(this.progress.size ? 'learnContinue' : 'learnFirst');
      resume.disabled = false;
      resume.onclick = () => this.#start(next);
      list.replaceChildren(...LESSONS.map((lesson, i) => {
        const li = document.createElement('li');
        const done = this.progress.get(lesson.id)?.status === 'completed';
        const inProgress = clampCheckpoint(lesson, this.progress.get(lesson.id)?.checkpoint) > 0;
        li.innerHTML = `<button type="button" class="learn-card" data-lesson="${lesson.id}">
          <span class="learn-number">0${i + 1}</span><span class="learn-card-name">${t(lesson.title)}</span>
          <span class="learn-card-state">${t(inProgress ? 'learnInProgress' : done ? 'learnComplete' : 'learnStart')}</span>
        </button>`;
        li.firstElementChild.onclick = () => this.#start(lesson);
        return li;
      }));
    };
    this.screen.querySelector('.learn-export').onclick = async () => {
      const status = this.status;
      try {
        await saveQueue;
        const url = URL.createObjectURL(new Blob([JSON.stringify(await exportProgress(), null, 2)], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'musicbox-learning.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        this.#status('learnExported', status);
      } catch { this.#status('learnStorageError', status); }
    };
    this.screen.querySelector('.learn-import').onclick = () => file.click();
    file.onchange = async () => {
      const backup = file.files[0];
      const status = this.status;
      file.value = '';
      if (!backup) return;
      try {
        if (backup.size > MAX_BACKUP_BYTES) throw new Error('too big');
        const data = JSON.parse(await backup.text());
        if (data?.app !== 'musicbox' || data?.kind !== 'learn-progress' || data.version !== 1) throw new Error('not a MusicBox backup');
        await saveQueue;
        await importProgress(data);
        await this.#loadProgress();
        paint();
        this.#status('learnImported', status);
      } catch { this.#status('learnImportError', status); }
    };
    try { await this.#loadProgress(); }
    catch { this.#status('learnStorageError'); }
    paint();
    if (focus && resume.isConnected) resume.focus();
  }

  #start(lesson) {
    this.#closePractice();
    this.lesson = lesson;
    this.index = clampCheckpoint(lesson, this.progress.get(lesson.id)?.checkpoint);
    this.errors = 0;
    this.startedAt = performance.now();
    this.screen.innerHTML = `<div class="learn-practice">
      <header class="learn-practice-head">
        <div class="learn-practice-nav"><button type="button" class="learn-back">${t('learnCourseBack')}</button>
          <details class="learn-help"><summary>${t('learnHelp')}</summary>
            <div class="learn-help-panel">
              <p class="learn-instruction">${t(lesson.hint)}</p>
              <ol class="learn-notes" dir="ltr" aria-label="${t('learnSequence')}"></ol>
              <div class="learn-actions"><button type="button" class="chip-btn learn-demo" disabled>${t('learnDemo')}</button>
                <button type="button" class="chip-btn learn-pulse" aria-pressed="false">${t('learnPulse')}</button>
                <button type="button" class="chip-btn learn-colors" aria-pressed="${this.hints.colors}">${t('learnColors')}</button>
                <button type="button" class="chip-btn learn-fingers" aria-pressed="${this.hints.fingers}">${t('learnFingers')}</button>
              </div>
            </div>
          </details>
        </div>
        <p class="learn-practice-context">${t('learnLessonNumber', LESSONS.indexOf(lesson) + 1)} <span aria-hidden="true">·</span> ${t(lesson.title)}</p>
        <div class="learn-current"><h1 class="learn-feedback" aria-live="polite" aria-atomic="true"></h1><span class="learn-step"></span></div>
        <progress class="learn-progress" max="${lesson.notes.length}" aria-label="${t('learnStepProgress')}"></progress>
        <p class="learn-status" role="status"></p>
      </header><div class="learn-piano-host"></div>
    </div>`;
    const q = sel => this.screen.querySelector(sel);
    this.status = q('.learn-status');
    this.feedback = q('.learn-feedback');
    this.demoButton = q('.learn-demo');
    this.pulseButton = q('.learn-pulse');
    this.notes = q('.learn-notes');
    this.help = q('.learn-help');
    this.step = q('.learn-step');
    this.progressBar = q('.learn-progress');
    this.#onOutsideHelp = e => { if (this.help.open && !this.help.contains(e.target)) this.help.open = false; };
    document.addEventListener('pointerdown', this.#onOutsideHelp);
    this.help.addEventListener('keydown', e => {
      if (e.key === 'Escape' && this.help.open) {
        this.help.open = false;
        this.help.querySelector('summary').focus();
      }
    });
    this.piano = new PianoView(q('.learn-piano-host'), {
      lesson: true,
      onLessonNote: midi => this.#played(midi),
      onAudioState: ready => { this.demoButton.disabled = !ready; },
    });
    this.piano.keyboard.setLabelMode(getLanguage() === 'he' ? 'hebrew' : 'latin');
    this.piano.keyboard.setShortcutHints(!matchMedia('(pointer: coarse)').matches);
    this.piano.keyboard.setKeyColors(this.hints.colors);
    this.piano.keyboard.setFiveFinger(this.hints.fingers);
    q('.learn-back').onclick = () => this.#showList(true);
    this.demoButton.onclick = () => {
      if (this.demoPlaying) this.#endDemo();
      else { this.help.open = false; this.#demo(); }
    };
    this.pulseButton.onclick = () => {
      if (this.pulse.running) this.pulse.stop();
      else {
        this.#endDemo();
        this.pulse.start();
        this.help.open = false;
      }
      this.pulseButton.setAttribute('aria-pressed', String(this.pulse.running));
    };
    for (const [key, method] of [['colors','setKeyColors'], ['fingers','setFiveFinger']]) {
      const button = q(`.learn-${key}`);
      button.onclick = () => {
        this.hints[key] = !this.hints[key];
        button.setAttribute('aria-pressed', String(this.hints[key]));
        this.piano.keyboard[method](this.hints[key]);
      };
    }
    this.#paintNotes();
    this.feedback.tabIndex = -1;
    this.feedback.focus({ preventScroll: true });
  }

  #label(midi) { return NOTE_LABELS[getLanguage()][midi]; }

  #paintNotes(demoIndex) {
    if (!this.lesson) return;
    const notes = this.lesson.notes;
    this.progressBar.value = this.index;
    this.step.textContent = t('learnStepCount', Math.min(this.index + 1, notes.length), notes.length);
    this.notes.replaceChildren(...notes.map((midi, i) => {
      const item = document.createElement('li');
      item.textContent = this.#label(midi);
      if (i < this.index) item.className = 'is-done';
      if (i === (demoIndex ?? this.index)) {
        item.className = demoIndex == null ? 'is-next' : 'is-demo';
        item.setAttribute('aria-current', 'step');
      }
      return item;
    }));
    this.piano?.keyboard.setLessonNote(notes[demoIndex ?? this.index], demoIndex != null);
    if (demoIndex == null && this.index < notes.length) this.feedback.textContent = t('learnNextNote', this.#label(notes[this.index]));
  }

  #played(midi) {
    if (this.demoPlaying || !this.lesson || this.index >= this.lesson.notes.length) return;
    const lesson = this.lesson;
    if (midi !== lesson.notes[this.index]) {
      this.errors++;
      this.feedback.textContent = t('learnTryNote', this.#label(lesson.notes[this.index]));
      return;
    }
    this.index++;
    this.#paintNotes();
    const finished = this.index === lesson.notes.length;
    const status = this.status;
    const checkpoint = { index: finished ? 0 : this.index, at: Date.now() };
    const score = Math.round(100 * lesson.notes.length / (lesson.notes.length + this.errors));
    const attempt = { lessonId: lesson.id, score, durationMs: Math.round(performance.now() - this.startedAt), details: { wrongNotes: this.errors } };
    saveQueue = saveQueue.then(async () => {
      await saveLessonProgress({ lessonId: lesson.id, checkpoint, ...(finished ? { status: 'completed', score } : {}) });
      if (finished) await recordAttempt(attempt);
    }).catch(() => this.#status('learnStorageError', status));
    if (!finished) return;
    this.pulse.stop();
    this.pulseButton.setAttribute('aria-pressed', 'false');
    this.feedback.textContent = t('learnWellDone');
    const next = LESSONS[LESSONS.indexOf(lesson) + 1];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chip-btn learn-next-lesson';
    button.textContent = t(next ? 'learnNextLesson' : 'learnBack');
    button.onclick = () => next ? this.#start(next) : this.#showList(true);
    this.help.open = false;
    this.help.hidden = true;
    this.step.hidden = true;
    this.feedback.after(button);
  }

  #demo() {
    this.demoPlaying = true;
    this.pulse.stop();
    this.pulseButton.setAttribute('aria-pressed', 'false');
    this.demoButton.textContent = t('learnStopDemo');
    this.feedback.textContent = t('learnListen');
    const play = i => {
      this.demoStop?.();
      this.demoStop = null;
      if (i >= this.lesson.notes.length) { this.#endDemo(); return; }
      this.#paintNotes(i);
      this.demoStop = this.piano.previewNote(this.lesson.notes[i]);
      this.demoTimer = setTimeout(() => play(i + 1), 500);
    };
    play(0);
  }

  #endDemo() {
    if (!this.demoPlaying) return;
    clearTimeout(this.demoTimer);
    this.demoStop?.();
    this.demoStop = null;
    this.demoPlaying = false;
    this.demoButton.textContent = t('learnDemo');
    this.#paintNotes();
    if (this.index === this.lesson.notes.length) this.feedback.textContent = t('learnWellDone');
  }

  #closePractice() {
    this.#endDemo();
    document.removeEventListener('pointerdown', this.#onOutsideHelp);
    this.pulse.stop();
    this.piano?.destroy();
    this.piano = null;
    this.lesson = null;
  }

  destroy() { this.#closePractice(); this.screen.remove(); }
}

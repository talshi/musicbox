import { t, getLanguage } from '../i18n.js';
import { PianoView } from '../piano/piano-view.js';
import { Metronome } from '../audio/metronome.js';
import { LESSONS, NOTE_LABELS } from './lessons.js';
import { exportProgress, getAllLessons, importProgress, recordAttempt, saveLessonProgress } from './progress.js';

const MAX_BACKUP_BYTES = 8 * 1024 * 1024;
const exerciseCheckpoint = (lesson, saved) =>
  (saved?.phase === 'guided' || saved?.phase === 'transfer') && Number.isInteger(saved.index)
  && saved.index >= 0 && saved.index < lesson[saved.phase].length ? saved : null;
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
      const checkpoint = LESSONS.filter(l => exerciseCheckpoint(l, this.progress.get(l.id)?.checkpoint))
        .sort((a,b) => this.progress.get(b.id).checkpoint.at - this.progress.get(a.id).checkpoint.at)[0];
      const next = checkpoint ?? LESSONS.find(l => this.progress.get(l.id)?.status !== 'completed') ?? LESSONS[0];
      resume.textContent = t(LESSONS.some(l => this.progress.has(l.id)) ? 'learnContinue' : 'learnFirst');
      resume.disabled = false;
      resume.onclick = () => this.#start(next);
      list.replaceChildren(...LESSONS.map((lesson, i) => {
        const li = document.createElement('li');
        const done = this.progress.get(lesson.id)?.status === 'completed';
        const inProgress = !!exerciseCheckpoint(lesson, this.progress.get(lesson.id)?.checkpoint);
        li.innerHTML = `<button type="button" class="learn-card" data-lesson="${lesson.id}">
          <span class="learn-number">${String(i + 1).padStart(2, '0')}</span><span class="learn-card-name">${t(lesson.title)}</span>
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
    const saved = exerciseCheckpoint(lesson, this.progress.get(lesson.id)?.checkpoint);
    this.phase = saved?.phase ?? 'intro';
    this.index = saved?.index ?? 0;
    this.errors = Number.isSafeInteger(saved?.errors) && saved.errors > 0 ? saved.errors : 0;
    this.hintUsed = saved?.hintUsed === true;
    this.hintVisible = false;
    this.startedAt = performance.now();
    this.screen.innerHTML = `<div class="learn-practice">
      <header class="learn-practice-head">
        <div class="learn-practice-nav"><button type="button" class="learn-back">${t('learnCourseBack')}</button>
          <details class="learn-help"><summary>${t('learnHelp')}</summary>
            <div class="learn-help-panel"><div class="learn-actions">
              <button type="button" class="chip-btn learn-colors">${t('learnColors')}</button>
              <button type="button" class="chip-btn learn-fingers">${t('learnFingers')}</button>
            </div></div>
          </details>
        </div>
        <p class="learn-practice-context">${t('learnLessonNumber', LESSONS.indexOf(lesson) + 1, LESSONS.length)} · ${t(lesson.title)}</p>
        <div class="learn-current"><h1 class="learn-feedback" aria-live="polite" aria-atomic="true" tabindex="-1"></h1><span class="learn-step" dir="ltr"></span></div>
        <p class="learn-concept"></p>
        <ol class="learn-notes" dir="ltr" aria-label="${t('learnSequence')}"></ol>
        <div class="learn-actions learn-task-actions">
          <button type="button" class="chip-btn learn-demo" disabled>${t('learnDemo')}</button>
          <button type="button" class="chip-btn learn-start-practice">${t('learnReady')}</button>
          <button type="button" class="chip-btn learn-pulse" aria-pressed="false">${t('learnPulse')}</button>
          <button type="button" class="chip-btn learn-hint" aria-pressed="false"></button>
          <button type="button" class="chip-btn learn-retry">${t('learnTransferAgain')}</button>
          <button type="button" class="chip-btn learn-next-lesson"></button>
        </div>
        <progress class="learn-progress" max="${lesson.guided.length + lesson.transfer.length}" aria-label="${t('learnStepProgress')}"></progress>
        <p class="learn-status" role="status"></p>
      </header><div class="learn-piano-host"></div>
    </div>`;
    const q = sel => this.screen.querySelector(sel);
    this.status = q('.learn-status');
    this.feedback = q('.learn-feedback');
    this.concept = q('.learn-concept');
    this.demoButton = q('.learn-demo');
    this.startButton = q('.learn-start-practice');
    this.pulseButton = q('.learn-pulse');
    this.hintButton = q('.learn-hint');
    this.retryButton = q('.learn-retry');
    this.nextButton = q('.learn-next-lesson');
    this.notes = q('.learn-notes');
    this.help = q('.learn-help');
    this.colorButton = q('.learn-colors');
    this.fingerButton = q('.learn-fingers');
    this.showFingers = this.hints.fingers || !!lesson.fingers;
    this.step = q('.learn-step');
    this.progressBar = q('.learn-progress');
    this.#onOutsideHelp = e => { if (this.help.open && !this.help.contains(e.target)) this.help.open = false; };
    document.addEventListener('pointerdown', this.#onOutsideHelp);
    this.help.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !this.help.open) return;
      this.help.open = false;
      this.help.querySelector('summary').focus();
    });
    this.piano = new PianoView(q('.learn-piano-host'), {
      lesson: true,
      lessonRangeEnd: lesson.rangeEnd,
      onLessonNote: midi => this.#played(midi),
      onAudioState: ready => { this.demoButton.disabled = !ready; },
    });
    this.piano.keyboard.setShortcutHints(!matchMedia('(pointer: coarse)').matches);
    this.piano.keyboard.setMiddleCMarker(false);
    this.backButton = q('.learn-back');
    this.backButton.onclick = () => this.#showList(true);
    this.demoButton.onclick = () => this.demoPlaying ? this.#finishDemo() : this.#demo();
    this.startButton.onclick = () => {
      this.#showExercise('guided');
      if (lesson.beat) this.#togglePulse();
    };
    this.pulseButton.onclick = () => this.#togglePulse();
    this.hintButton.onclick = () => {
      this.hintVisible = !this.hintVisible;
      this.hintUsed ||= this.hintVisible;
      this.#paint();
      this.#save();
    };
    this.retryButton.onclick = () => this.#showExercise('transfer');
    const next = LESSONS[LESSONS.indexOf(lesson) + 1];
    this.nextButton.textContent = t(next ? 'learnNextLesson' : 'learnBack');
    this.nextButton.onclick = () => next ? this.#start(next) : this.#showList(true);
    this.colorButton.onclick = () => {
      this.hints.colors = !this.hints.colors;
      this.#paint();
    };
    this.fingerButton.onclick = () => {
      this.showFingers = !this.showFingers;
      this.hints.fingers = this.showFingers;
      this.#paint();
    };
    this.#paint();
    this.feedback.focus({ preventScroll: true });
  }

  #showExercise(phase) {
    this.#endDemo();
    this.help.open = false;
    this.phase = phase;
    this.index = 0;
    if (phase === 'transfer') {
      this.errors = 0;
      this.hintUsed = false;
      this.hintVisible = false;
    }
    this.#paint();
    this.#save();
    this.feedback.focus({ preventScroll: true });
  }

  #label(midi) { return NOTE_LABELS[getLanguage()][midi]; }

  #paint({ wrong = false, demoIndex } = {}) {
    const { lesson, phase, index } = this;
    const intro = phase === 'intro', guided = phase === 'guided';
    const transfer = phase === 'transfer', finished = phase === 'finished';
    const notes = intro ? lesson.guided : lesson[phase];
    const target = notes?.[demoIndex ?? index];
    const keyboard = this.piano.keyboard;
    this.screen.dataset.phase = phase;
    keyboard.setLessonNote((demoIndex != null || guided || (transfer && this.hintVisible)) ? target : null, demoIndex != null);
    keyboard.setLabelMode(guided ? (getLanguage() === 'he' ? 'hebrew' : 'latin') : 'off');
    keyboard.setKeyColors(guided && this.hints.colors);
    keyboard.setFiveFinger(guided && this.showFingers);
    this.colorButton.setAttribute('aria-pressed', String(this.hints.colors));
    this.fingerButton.setAttribute('aria-pressed', String(this.showFingers));
    this.help.hidden = !guided;
    this.demoButton.hidden = this.startButton.hidden = !intro;
    this.demoButton.textContent = t(this.demoPlaying ? 'learnStopDemo' : 'learnDemo');
    this.startButton.disabled = !!this.demoPlaying;
    this.pulseButton.hidden = !lesson.beat || !(guided || transfer);
    this.hintButton.hidden = !transfer;
    this.hintButton.textContent = t(this.hintVisible ? 'learnHintOff' : 'learnHintOn');
    this.hintButton.setAttribute('aria-pressed', String(this.hintVisible));
    this.retryButton.hidden = !finished || !this.hintUsed;
    this.nextButton.hidden = !finished;
    this.backButton.hidden = finished && lesson === LESSONS.at(-1);
    this.feedback.textContent = intro ? t(this.demoPlaying ? 'learnListen' : 'learnObserve')
      : guided ? t(wrong ? 'learnTryNote' : 'learnNextNote', this.#label(target))
      : transfer ? t(wrong ? 'learnOwnTry' : 'learnTransfer')
      : t('learnWellDone');
    this.concept.textContent = intro ? t(lesson.goal)
      : transfer && lesson.challenge ? t(lesson.challenge)
      : finished ? t(this.hintUsed ? 'learnAssisted' : 'learnIndependent') : '';
    this.step.textContent = guided || transfer ? t('learnStepCount', index + 1, notes.length) : '';
    this.progressBar.value = finished ? this.progressBar.max : (transfer ? lesson.guided.length : 0) + index;
    this.notes.hidden = !transfer || !!lesson.challenge;
    this.notes.replaceChildren(...(this.notes.hidden ? [] : notes.map((midi, i) => {
      const item = document.createElement('li');
      item.textContent = this.#label(midi);
      if (i < index) item.className = 'is-done';
      if (i === index) {
        item.className = 'is-current';
        item.setAttribute('aria-current', 'step');
      }
      return item;
    })));
  }

  #played(midi) {
    const { phase, lesson } = this;
    if (phase !== 'guided' && phase !== 'transfer') return;
    if (midi !== lesson[phase][this.index]) {
      if (phase === 'transfer') {
        this.errors++;
        this.#save();
      }
      this.#paint({ wrong: true });
      return;
    }
    this.index++;
    if (this.index < lesson[phase].length) {
      this.#paint();
      this.#save();
    } else if (phase === 'guided') {
      this.#showExercise('transfer');
    } else {
      this.phase = 'finished';
      this.#stopPulse();
      this.#paint();
      this.#save();
      this.feedback.focus({ preventScroll: true });
    }
  }

  #save() {
    const { lesson, phase, index, errors, hintUsed, status } = this;
    const finished = phase === 'finished';
    const score = finished && !hintUsed ? Math.round(100 * lesson.transfer.length / (lesson.transfer.length + errors)) : null;
    const checkpoint = finished ? { at: Date.now() } : { at: Date.now(), phase, index, errors, hintUsed };
    const attempt = finished ? { lessonId: lesson.id, score, durationMs: Math.round(performance.now() - this.startedAt),
      details: { wrongNotes: errors, hintUsed, exercise: 'pitch-transfer' } } : null;
    saveQueue = saveQueue.then(async () => {
      await saveLessonProgress({ lessonId: lesson.id, checkpoint, ...(finished ? { status: 'completed', score } : {}) });
      if (attempt) await recordAttempt(attempt);
    }).catch(() => this.#status('learnStorageError', status));
  }

  #togglePulse() {
    if (this.pulse.running) this.#stopPulse();
    else {
      this.pulse.start();
      this.pulseButton.setAttribute('aria-pressed', 'true');
    }
  }

  #stopPulse() {
    this.pulse.onBeat = null;
    this.pulse.stop();
    this.pulseButton?.setAttribute('aria-pressed', 'false');
  }

  #demo() {
    this.demoPlaying = true;
    const { guided, beat } = this.lesson;
    let i = 0;
    const play = () => {
      this.demoStop?.();
      this.demoStop = null;
      if (i >= guided.length) { this.#finishDemo(); return; }
      this.#paint({ demoIndex: i });
      this.demoStop = this.piano.previewNote(guided[i++]);
      if (!beat) this.demoTimer = setTimeout(play, 480);
    };
    if (beat) {
      this.#paint();
      this.pulse.onBeat = play;
      this.pulse.start();
    } else play();
  }

  #finishDemo() {
    this.#endDemo();
    this.#paint();
  }

  #endDemo() {
    if (!this.demoPlaying) return;
    clearTimeout(this.demoTimer);
    this.demoStop?.();
    this.demoStop = null;
    this.#stopPulse();
    this.demoPlaying = false;
  }

  #closePractice() {
    this.#endDemo();
    document.removeEventListener('pointerdown', this.#onOutsideHelp);
    this.#stopPulse();
    this.piano?.destroy();
    this.piano = null;
    this.lesson = null;
  }

  destroy() { this.#closePractice(); this.screen.remove(); }
}

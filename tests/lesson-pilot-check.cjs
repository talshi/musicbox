// Browser integration tests. See tests/lesson-pilot.md for how to run.
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright-core');
const appRoot = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };

// A local test tone exercises sample decode and the real audio/note handlers
// without calling the existing sample CDN or introducing any app dependency.
function testTone() {
  const samples = 8000;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round(2400 * Math.sin(i * Math.PI * 2 * 440 / 16000)), 44 + i * 2);
  return wav;
}

const courseServer = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const file = path.resolve(appRoot, url.pathname.replace(/^\/musicbox\//, '') || 'index.html');
  if (!file.startsWith(`${appRoot}${path.sep}`)) { res.writeHead(404).end(); return; }
  try {
    const content = await fs.readFile(file);
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream' }).end(content);
  } catch { res.writeHead(404).end(); }
});

const ids = ['middle-c-v2', 'do-re-mi-v2', 'five-fingers-v2', 'morning-walk-v2', 'steady-beat', 'three-note-tune'];
const guided = [[60], [60, 62, 64, 62, 60], [60, 62, 64, 65, 67], [60, 64, 67, 64, 62, 65, 64, 60], [60, 62, 64], [60, 62, 64, 62, 60]];
const transfer = [[72], [64, 62, 60], [67, 65, 64, 62, 60], [60, 64, 67, 62, 60], [64, 60, 62], [64, 64, 62, 64, 60]];
const keys = { 60: 'KeyA', 62: 'KeyS', 64: 'KeyD', 65: 'KeyF', 67: 'KeyG', 72: 'KeyK' };
const phase = (page, state) => page.locator(`.learn-view[data-phase="${state}"]`).waitFor();
const database = (page, operation, id) => page.evaluate(async ([operation, id]) => {
  const progress = await import('/musicbox/src/learn/progress.js?v=0.14.0-rc.1');
  if (operation === 'seedOld') return progress.saveLessonProgress({ lessonId: id, status: 'completed', score: 100, checkpoint: { index: 1, at: 1 } });
  if (operation === 'attempts') return progress.getAttempts(id);
  return progress.getLesson(id);
}, [operation, id]);
const tap = async (page, midi) => {
  const bounds = await page.locator(`.lesson-keyboard .key[data-midi="${midi}"]`).boundingBox();
  assert(bounds);
  await page.touchscreen.tap(bounds.x + bounds.width * 0.5, bounds.y + bounds.height * 0.85);
};
const waitForAudio = page => page.waitForFunction(() => document.querySelector('.learn-piano-host #loading')?.classList.contains('hidden'));
const noClues = async page => assert.equal(await page.locator('.lesson-target, .lesson-demo-key, .lesson-keyboard .label:not([hidden]), .lesson-keyboard .finger, .lesson-keyboard .pitch-dot, .lesson-keyboard .mid-c-dot').count(), 0);
const screenshot = async (page, name) => {
  if (process.env.MUSICBOX_SCREENSHOTS) await page.screenshot({ path: path.join(process.env.MUSICBOX_SCREENSHOTS, `${name}.png`), animations: 'disabled' });
};
async function load(context, origin, language = 'he', seed = false) {
  const tone = testTone();
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.hostname === 'smpldsnds.github.io') return route.fulfill({ status: 200, contentType: 'audio/wav', body: tone });
    throw new Error(`Unexpected external request: ${url.origin}`);
  });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on('response', res => { if (res.status() >= 400 && res.url().startsWith(origin)) errors.push(`${res.status()} ${res.url()}`); });
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(`${origin}/musicbox/`);
  if (language === 'en') {
    await page.locator('#settings-btn').click();
    await page.locator('#lang-select').selectOption('en');
    await page.locator('#settings-sheet').click({ position: { x: 640, y: 5 } });
  }
  if (seed) await database(page, 'seedOld', 'middle-c');
  const openCourse = () => page.getByRole('button', { name: language === 'he' ? 'לימוד' : 'Learn', exact: true }).click();
  await openCourse().catch(async error => {
    console.error({ errors, title: await page.title(), body: (await page.locator('body').innerText()).slice(0, 600) });
    throw error;
  });
  await page.locator('.learn-card').last().waitFor();
  assert.equal(await page.locator('.learn-card').count(), 6);
  return { page, errors, openCourse };
}

async function main() {
  await new Promise(resolve => courseServer.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${courseServer.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const { page, errors, openCourse } = await load(mobile, origin, 'he', true);
    await screenshot(page, 'musicbox-course-mobile');
    const openLesson = id => page.locator(`.learn-card[data-lesson="${id}"]`).click();
    await openLesson(ids[0]);
    await phase(page, 'intro');
    await waitForAudio(page);
    await screenshot(page, 'musicbox-intro-mobile');
    await page.locator('.learn-demo').click();
    assert.equal(await page.locator('.lesson-demo-key').getAttribute('data-midi'), '60');
    await page.locator('.learn-start-practice').click(); // waits until demonstration has completed
    await phase(page, 'guided');
    await page.locator('.learn-help summary').click();
    await page.locator('.learn-colors').click();
    await page.locator('.learn-fingers').click();
    await page.locator('.learn-help summary').click();
    assert.equal(await page.locator('.lesson-target').getAttribute('data-midi'), '60');
    await screenshot(page, 'musicbox-guided-mobile');
    await tap(page, 60);
    await phase(page, 'transfer');
    await noClues(page);
    await screenshot(page, 'musicbox-transfer-mobile');
    await tap(page, 60); // same pitch class, wrong octave for this challenge
    await phase(page, 'transfer');
    await noClues(page);
    assert.deepEqual(await database(page, 'attempts', ids[0]), []);
    await page.locator('.learn-hint').click();
    assert.equal(await page.locator('.lesson-target').getAttribute('data-midi'), '72');
    await screenshot(page, 'musicbox-hint-mobile');
    await page.locator('.learn-back').click();
    await openLesson(ids[0]);
    await phase(page, 'transfer');
    await waitForAudio(page);
    await noClues(page); // resume doesn't light a key, or forget prior hint use
    await tap(page, 72);
    await phase(page, 'finished');
    assert.match(await page.locator('.learn-concept').innerText(), /רֶמֶז/);
    await page.locator('.learn-retry').click();
    await phase(page, 'transfer');
    await noClues(page);
    await tap(page, 72);
    await phase(page, 'finished');
    await page.locator('.learn-back').click();
    await page.locator('.learn-card-state').filter({ hasText: /^הושלם$/ }).waitFor();
    const firstAttempts = await database(page, 'attempts', ids[0]);
    assert.deepEqual(firstAttempts.map(x => [x.score, x.details.wrongNotes, x.details.hintUsed]), [[null, 1, true], [100, 0, false]]);
    assert.equal((await database(page, 'lesson', 'middle-c')).bestScore, 100);
    // Reload the page (not just the view) and resume in the transfer phase.
    await openLesson(ids[1]);
    await page.locator('.learn-start-practice').click();
    await waitForAudio(page);
    for (const midi of guided[1]) await tap(page, midi);
    await phase(page, 'transfer');
    await tap(page, transfer[1][0]);
    await page.waitForFunction(async id => {
      const progress = await import('/musicbox/src/learn/progress.js?v=0.14.0-rc.1');
      return (await progress.getLesson(id))?.checkpoint?.index === 1;
    }, ids[1]);
    await page.reload();
    await openCourse();
    await page.locator('.learn-continue').click();
    await phase(page, 'transfer');
    await waitForAudio(page);
    await noClues(page);
    assert.equal(await page.locator('.learn-step').innerText(), '2 / 3');
    for (const midi of transfer[1].slice(1)) await tap(page, midi);
    await phase(page, 'finished');
    assert.deepEqual(errors, []);
    await mobile.close();
    console.log('PASS: Hebrew touch UI, demo, guided cues, independent octave challenge, wrong note, hints, retry, historical scores and checkpoint reload.');

    const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const { page: pc, errors: pcErrors } = await load(desktop, origin, 'en');
    for (let i = 0; i < ids.length; i++) {
      await pc.locator(`.learn-card[data-lesson="${ids[i]}"]`).click();
      await phase(pc, 'intro');
      await waitForAudio(pc);
      assert.match(await pc.locator('.learn-practice-context').innerText(), new RegExp(`Lesson ${i + 1} of 6`));
      if (i === 4) {
        await pc.locator('.learn-demo').click();
        await pc.locator('.lesson-demo-key[data-midi="60"]').waitFor();
        await pc.locator('.lesson-demo-key[data-midi="62"]').waitFor();
        await pc.locator('.lesson-demo-key[data-midi="64"]').waitFor();
      }
      await pc.locator('.learn-start-practice').click();
      await phase(pc, 'guided');
      if (i === 4) assert.equal(await pc.locator('.learn-pulse').getAttribute('aria-pressed'), 'true');
      for (const midi of guided[i]) {
        assert.equal(await pc.locator('.lesson-target').getAttribute('data-midi'), String(midi));
        await pc.keyboard.press(keys[midi]);
      }
      await phase(pc, 'transfer');
      await noClues(pc);
      if (i > 0) assert.equal(await pc.locator('.learn-notes li').count(), transfer[i].length);
      if (i === 4) {
        await pc.locator('.learn-pulse').click();
        assert.equal(await pc.locator('.learn-pulse').getAttribute('aria-pressed'), 'false');
        await pc.setViewportSize({ width: 740, height: 390 });
        await screenshot(pc, 'musicbox-beat-landscape');
        await pc.setViewportSize({ width: 1280, height: 800 });
      }
      for (const midi of transfer[i]) await pc.keyboard.press(keys[midi]);
      await phase(pc, 'finished');
      assert.match(await pc.locator('.learn-concept').innerText(), /without a hint/);
      if (i === 5) await screenshot(pc, 'musicbox-finished-desktop');
      await pc.locator(i === ids.length - 1 ? '.learn-next-lesson' : '.learn-back').click();
      await pc.locator(`.learn-card[data-lesson="${ids[i]}"]`).getByText('Complete', { exact: true }).waitFor();
      const attempts = await database(pc, 'attempts', ids[i]);
      assert.deepEqual(attempts.map(x => [x.score, x.details.wrongNotes, x.details.hintUsed]), [[100, 0, false]]);
    }
    assert.deepEqual(pcErrors, []);
    console.log('PASS: all six English lessons from intro to scored keyboard transfer; repeated notes, rhythm demo and beat control; no page errors.');
  } finally {
    await browser?.close();
    courseServer.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

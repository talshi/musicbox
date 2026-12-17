# Six short piano lessons: candidate verification

This is an isolated candidate, not a release. The six lessons sit under **Learn**. For a manual preview, serve the repo from its parent directory with `python3 -m http.server 8000` (rename the checkout directory to `musicbox` if needed) and open `http://localhost:8000/musicbox/`. The app's existing sample CDN is unchanged; there is no new service or microphone access. The browser test uses local synthetic sound fixtures instead.

## Browser integration check

Use Node.js, an installed Chromium/Chrome, and the test-only `playwright-core` package. Install it outside the repo and run the test from the repo root:

```sh
TEST_DEPS=$(mktemp -d)
npm install --prefix "$TEST_DEPS" --no-audit --no-fund playwright-core
NODE_PATH="$TEST_DEPS/node_modules" CHROMIUM_PATH=/usr/bin/google-chrome \
  node tests/lesson-pilot-check.cjs
```

Set `MUSICBOX_SCREENSHOTS` to an existing directory to save screenshots. The check covers six lessons end to end, mobile touch and desktop keyboard, Hebrew and English, sample decoding with a fixture, automatic guided targets, an unlit transfer, incorrect octave rejection, hint use and a fresh unassisted retry, persistence across reload, and keeping the old lesson scores separate.

## Human test before calling the pilot effective

1. With no instruction from an adult beyond opening Learn, try the Middle C demonstration, then guided practice and the unlit prompt. Observe whether the learner finds the next C before asking for a hint. Don't count a hint-assisted finish as independent.
2. In the steady-beat lesson, try the demo and play one note per click. This app checks pitches in order, not timing or fingering. Observe whether the learner can stay with the beat.
3. Try the final three-note tune and watch for the repeated note. Ask the learner to play the new phrase without a lit key. Record where they needed help rather than relying on completion alone.

Revised lesson results are separate from old guided-only results. Earlier progress remains in the local store and in backups; it does not mark the revised lessons as complete. The new attempts record wrong pitches and hint use separately. No production user data or account is needed.

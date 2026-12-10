# MusicBox

Musical instruments in the browser — piano first, drums next. Hebrew RTL UI,
touch-first, free to host, no build step.

**Live:** https://talshi.github.io/musicbox/

## What it is

- **Piano (v1):** a playable 88-key grand piano using the
  [Salamander Grand Piano](https://github.com/sfzinstruments/SalamanderGrandPiano)
  samples through the [smplr](https://github.com/danigb/smplr/) library.
  Multi-touch, glissando, sustain pedal, velocity by touch position,
  concert-hall reverb, pinch-to-zoom + drag minimap, computer-keyboard input.
- **Pads (v2):** a generic 4x4 pad grid. Each pad is a named sample slot —
  the grid itself is instrument-agnostic, so any sound pack can load into it.
  Ships with five packs in the classic naming style: Electronic (TR-808,
  the default) and Dance (Casio-RZ1) stream from smplr's drum machines;
  Studio, Rock and Jazz play real acoustic kit one-shots vendored in the
  repo (see Sample credits below). Acoustic kits have no clap/clave/conga/
  shaker, so those pads keep their 808 sounds. Pads carry per-instrument
  colors (Settings toggle) defined on the semantic slots, so families keep
  their hues across packs; kit themes can override them.
- **Later:** a visual drum-kit UI (Real Drum style) layered on the same packs,
  kit themes, chord mode, recording + looper, synth, MIDI input,
  metronome / tuner / rhythm coach, two-player mode, learning missions with
  song tutorials, personal chord book.

## Running locally

No build step — it's plain HTML/CSS/ES modules. Any static server works:

```bash
# from the repo root
python3 -m http.server 8000
# then open http://localhost:8000
```

> Sample caching (CacheStorage) only activates on `https` or `localhost`.
> Opening `index.html` directly as a `file://` URL will not work — browsers
> block ES modules there. Use the server command above.

## Sample credits

The acoustic pad packs use one-shot samples from these free drum libraries
(extracted, trimmed, level-matched and encoded to ogg + m4a; see
`samples/<pack>/`):

- **Studio:** [Big Rusty Drums](https://github.com/sfzinstruments/karoryfer.big-rusty-drums)
  by Karoryfer Samples, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/),
  via the ready-mapped one-shots at
  [midi.community](https://midi.community/sounds/big-rusty-drums/LICENSE.txt)
  (same CC0 terms).
- **Rock:** [SM Drums](https://github.com/sfzinstruments/SMDrums) by Scott
  McLean, Tod Stillwell and Suleiman Ali, released into the
  [public domain](https://smmdrums.wordpress.com/).
- **Jazz:** [Swirly Drums](https://github.com/sfzinstruments/karoryfer.swirly-drums)
  (brushes + hand percussion) by Karoryfer Samples, CC0 1.0.
- Clap, clave, conga, cowbell and shaker pads in the acoustic packs keep
  their TR-808 sounds from smplr's
  [drum-machines](https://smpldsnds.github.io/) set.

## Kids display aids (Settings)

Optional piano display helpers for young learners, all off by default:

- **Colored keyboard:** each white key carries its pitch-class color in the
  Boomwhackers/Chroma-Notes standard (C red, D orange, E yellow, F green,
  G light blue, A purple, B pink): a ring around the shortcut badge at the
  bottom of the key, or a small dot there when the key has no badge — the
  on-screen equivalent of colored key stickers.
- **Five-finger position:** numbers 1-5 on the C-G home position; like the
  shortcut badges, the numbers follow the octave currently on screen.
- **Middle C marker:** a blue dot on Middle C (C4) as a landmark anchor.

## Computer keyboard shortcuts

The piano and the pads are both playable from a physical keyboard. The mapping follows physical
key positions (`event.code`), so it works with any input language, including a
Hebrew keyboard layout.

**The shortcuts follow the octave on screen:** `A` always plays the lowest
(leftmost) C visible right now, `K` the C above it. Scroll or zoom to another
octave and the badges — and what each letter plays — move with the view.

- White keys: `A S D F G H J K` = C D E F G A B C
- Black keys: `W E T Y U` (the row above the corresponding white keys)
- `Z` / `X`: scroll one octave down/up (the anchor follows the view)
- `Space`: hold for the sustain pedal

Toggle the on-key letter badges in Settings.

### Pads

The pad rows mirror the keyboard rows (badges on the pads, toggle in Settings):

- `1 2 3 4` — top pad row (congas + shaker)
- `Q W E R` — cymbal / rim / cowbell / clave row
- `A S D F` — open hi-hat + toms row
- `Z X C V` — bottom row: kick, snare, clap, closed hi-hat

## Deploying

The site is fully static: serve the repo root as-is.

- **GitHub Pages:** repo Settings → Pages → deploy from branch `main`, `/ (root)`.
  Every merge to `main` goes live automatically, no build needed.
  (Requires the repo to be public, or a GitHub plan that allows Pages on private repos.)
  Pages caches assets for 10 minutes (`max-age=600`): when editing `styles/main.css`
  or `src/main.js`, bump the `?v=N` query on their tags in `index.html` so returning
  visitors pick up the change right away.
- **Cloudflare Pages** works too (free with private repos): framework preset "None",
  build command empty, output directory `/`.

## Architecture

```
index.html            App shell (RTL, loads src/main.js)
styles/main.css       All styling; dark theme, touch-first, no page scroll
src/
  main.js             Entry: language, side nav, tab routing
  i18n.js             All UI strings (he/en) — language switch swaps the whole UI
  ui/icons.js         Inline SVG icons (no external icon font)
  audio/engine.js     Shared AudioContext, master volume, sample cache, latency metrics
  piano/piano-view.js Piano screen: toolbar, settings, loading, note routing
  piano/keyboard.js   88-key keyboard: multi-touch, glissando, zoom, minimap
  pads/pads-view.js   Pads screen: toolbar, pack loading, settings
  pads/pad-grid.js    Generic 4x4 pad grid: slots, hit flash, key badges
  pads/packs.js       Sound packs: 16 semantic slots -> per-machine sample names
vendor/smplr.mjs      Vendored smplr v1.3.0 (MIT) — pinned, no runtime CDN for code
```

Design rules the code follows (from the owner's product preferences):

- Hebrew RTL UI; the keyboard itself stays LTR (low notes on the left).
- The app never scrolls the page; the keyboard fills the screen.
- Icons with tooltips instead of text buttons; one tooltip style.
- Progress bars fill left-to-right and continuously.
- Settings: one main control, details hidden under "Advanced".
- All dates (when they appear) in `dd/mm/yy`.

### Audio latency

Touch-to-sound latency matters (target device: Samsung tablet). The engine:

- creates the `AudioContext` with `latencyHint: "interactive"`,
- resumes audio on the first user gesture,
- starts notes directly inside the `pointerdown` handler,
- caches samples in `CacheStorage` after the first visit.

Measured values for the current device (engine buffer, output path, and
touch→sound dispatch) are shown in Settings → Advanced.

### Data storage

Settings live in `localStorage`. Learning progress (teaching stage) lives in
IndexedDB via `src/learn/progress.js`: three stores — `lessons` (per-lesson
status, best score, stars, completion date), `attempts` (append-only history,
indexed by `[lessonId, ts]`) and `profile` (practice streak, last practice
day, totals). Schema is versioned with migrations; export/import uses the same
JSON envelope as the songs library; `requestPersistentStorage()` asks the
browser not to evict the data. Everything stays **browser-only by design**:
per-device data, no server, no sync. Keep instrument code free of network
writes so that stays true. Run the storage checks at
`tests/progress-check.html` (serve the repo over HTTP first).

### Samples

Salamander Grand Piano samples stream from `smpldsnds.github.io` (free, hosted
by the smplr project) and are cached in the browser. If that host ever becomes
a problem, mirror the sample set into this repo (or another static host) and
pass `baseUrl` to `SplendidGrandPiano` — no other code changes needed.

## License

Code: MIT. Salamander samples: CC-BY 3.0 (Alexander Holm). smplr: MIT (danigb).

## Cache busting

GitHub Pages caches assets for 10 minutes. Every change bumps `?v=N` in
`index.html`: the css link, the `main.js` tag, and the import map, which
versions every internal ES module so returning visitors never run stale
code after a deploy.

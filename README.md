# MusicBox

Musical instruments in the browser — piano first, drums next. Hebrew RTL UI,
touch-first, free to host, no build step.

**Live:** _deployed URL goes here once hosting is set up_

## What it is

- **Piano (v1):** a playable 88-key grand piano using the
  [Salamander Grand Piano](https://github.com/sfzinstruments/SalamanderGrandPiano)
  samples through the [smplr](https://github.com/danigb/smplr/) library.
  Multi-touch, glissando, sustain pedal, velocity by touch position,
  concert-hall reverb, pinch-to-zoom + drag minimap, computer-keyboard input.- **Drums:** planned next (smplr DrumMachine).
- **Later:** metronome / tuner / rhythm coach, personal chord book.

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

## Computer keyboard shortcuts

The piano is playable from a physical keyboard. The mapping follows physical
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

Settings live in `localStorage`. Future progress tracking (teaching stage) is
**browser-only by design**: per-device data, no server, no sync — plan on
IndexedDB (or sqlite-wasm if relations get complex). Keep instrument code free
of network writes so that stays true.

### Samples

Salamander Grand Piano samples stream from `smpldsnds.github.io` (free, hosted
by the smplr project) and are cached in the browser. If that host ever becomes
a problem, mirror the sample set into this repo (or another static host) and
pass `baseUrl` to `SplendidGrandPiano` — no other code changes needed.

## License

Code: MIT. Salamander samples: CC-BY 3.0 (Alexander Holm). smplr: MIT (danigb).

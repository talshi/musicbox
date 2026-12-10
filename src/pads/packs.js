// MusicBox — sound packs for the generic pad grid.
//
// A pad is a named sample slot: the grid never knows what instrument it is
// playing. A "pack" maps the 16 semantic slots to sample names of one smplr
// drum machine, so future non-drum packs (or the visual Real-Drum-style kit,
// which reuses these packs) need no engine changes.
//
// Slot layout is fixed across packs — muscle memory carries over:
//   bottom row: kick, snare, clap, closed hi-hat
//   row 2:      open hi-hat, low/mid/high toms
//   row 3:      cymbal, rim/stick, cowbell, clave/tambourine
//   top row:    low/mid/high conga, shaker/maraca

// Each slot owns a color: families keep their hues across every pack so
// muscle memory carries over, and kit themes can override per pack later.
// Muted tones tuned for the dark theme.
export const SLOTS = [
  { id: "kick", he: "בס", en: "Kick", color: "#e5534b" },
  { id: "snare", he: "סנר", en: "Snare", color: "#4f8cff" },
  { id: "clap", he: "מחיאת כף", en: "Clap", color: "#3fb6a8" },
  { id: "hh-closed", he: "האט סגור", en: "Hi-hat", color: "#9fb4c7" },
  { id: "hh-open", he: "האט פתוח", en: "Open hat", color: "#c3d5e8" },
  { id: "tom-low", he: "טום נמוך", en: "Low tom", color: "#2f8f46" },
  { id: "tom-mid", he: "טום אמצע", en: "Mid tom", color: "#46ad5e" },
  { id: "tom-hi", he: "טום גבוה", en: "High tom", color: "#63cc7b" },
  { id: "cymbal", he: "מצילה", en: "Cymbal", color: "#f0b429" },
  { id: "rim", he: "רים", en: "Rim", color: "#b07d4f" },
  { id: "cowbell", he: "קאובל", en: "Cowbell", color: "#9e7bff" },
  { id: "clave", he: "קלאווה", en: "Clave", color: "#e579b9" },
  { id: "conga-low", he: "קונגה נמוכה", en: "Low conga", color: "#d4692a" },
  { id: "conga-mid", he: "קונגה", en: "Conga", color: "#e07b3a" },
  { id: "conga-hi", he: "קונגה גבוהה", en: "High conga", color: "#ec8d4a" },
  { id: "shaker", he: "מרקס", en: "Maraca", color: "#e8c547" },
];

// Two kinds of packs:
//  - `machine`: a smplr drum machine streamed from smpldsnds.github.io
//    (electronic sounds — the TR-808 is canonical there).
//  - `local`: real acoustic kit one-shots vendored in the repo under
//    samples/<pack>/ (see README → Sample credits). Slot names double as
//    file names, so every local pack uses the same 16-name list. Acoustic
//    kits have no clap/clave/congas/shaker, so those slots keep their 808
//    sounds (vendored alongside) — the same mixed approach Real Drum takes.
//
// Pack names follow the classic drum-app style Tal asked for
// (standard / studio / rock / jazz / dance / electronic …).

const LOCAL_SLOTS = [
  "kick", "snare", "clap", "hh-closed",
  "hh-open", "tom-low", "tom-mid", "tom-hi",
  "cymbal", "rim", "cowbell", "clave",
  "conga-low", "conga-mid", "conga-hi", "shaker",
];

export const PACKS = [
  {
    id: "electronic",
    he: "אלקטרוני",
    en: "Electronic",
    machine: "TR-808", // the default pack — Tal's pick
    samples: [
      "kick", "snare", "clap", "hihat-close",
      "hihat-open", "tom-low", "mid-tom", "tom-hi",
      "cymbal", "rimshot", "cowbell", "clave",
      "conga-low", "conga-mid", "conga-hi", "maraca",
    ],
  },
  {
    id: "studio",
    he: "סטודיו",
    en: "Studio",
    local: "samples/studio", // Big Rusty Drums (Karoryfer Samples, CC0)
    samples: LOCAL_SLOTS,
  },
  {
    id: "rock",
    he: "רוק",
    en: "Rock",
    local: "samples/rock", // SM Drums (public domain)
    // The original first-120 ms RMS puts the toms 5-7 dB over the snare and
    // hi-hats 9-12 dB under it. Trim without flattening the kit's dynamics.
    hitVelocities: { 'tom-low': 84, 'tom-mid': 79, 'tom-hi': 82, 'hh-closed': 119, 'hh-open': 112 },
    samples: LOCAL_SLOTS,
  },
  {
    id: "jazz",
    he: "ג'אז",
    en: "Jazz",
    local: "samples/jazz", // Swirly Drums (Karoryfer Samples, CC0) — brushes
    samples: LOCAL_SLOTS,
  },
  {
    id: "dance",
    he: "דאנס",
    en: "Dance",
    machine: "Casio-RZ1", // small machine: toms/clave cover the conga slots
    samples: [
      "kick", "snare", "clap", "hihat-closed",
      "hihat-open", "tom-1", "tom-2", "tom-3",
      "crash", "ride", "cowbell", "clave",
      "tom-1", "tom-2", "tom-3", "clave",
    ],
  },
];

export const DEFAULT_PACK_ID = "electronic";

export function getPack(id) {
  return PACKS.find((p) => p.id === id) ?? PACKS[0];
}

/** Standard touch level, with small per-pack trims independent of the artwork. */
export function getHitVelocity(pack, slotIndex) {
  return pack.hitVelocities?.[SLOTS[slotIndex]?.id] ?? 100;
}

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

// Pack names follow the classic drum-app style Tal asked for
// (standard / studio / rock / jazz / dance / electronic …).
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
    machine: "LM-2", // LinnDrum — the most acoustic-sounding built-in
    samples: [
      "kick", "snare-m", "clap", "hhclosed",
      "hhopen", "tom-l", "tom-m", "tom-h",
      "crash", "stick-m", "cowbell", "tambourine",
      "conga-l", "conga-m", "conga-h", "cabasa",
    ],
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
  {
    id: "rock",
    he: "רוק",
    en: "Rock",
    machine: "MFB-512", // analog, 9 voices: variations fill the grid
    samples: [
      "kick", "snare", "clap", "hihat-closed",
      "hihat-open", "tom-low", "tom-mid", "tom-hi",
      "cymbal", "cymbal", "snare", "clap",
      "tom-low", "tom-mid", "tom-hi", "hihat-open",
    ],
  },
];

export const DEFAULT_PACK_ID = "electronic";

export function getPack(id) {
  return PACKS.find((p) => p.id === id) ?? PACKS[0];
}

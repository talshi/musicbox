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

export const SLOTS = [
  { id: "kick", he: "בס", en: "Kick" },
  { id: "snare", he: "סנר", en: "Snare" },
  { id: "clap", he: "מחיאת כף", en: "Clap" },
  { id: "hh-closed", he: "האט סגור", en: "Hi-hat" },
  { id: "hh-open", he: "האט פתוח", en: "Open hat" },
  { id: "tom-low", he: "טום נמוך", en: "Low tom" },
  { id: "tom-mid", he: "טום אמצע", en: "Mid tom" },
  { id: "tom-hi", he: "טום גבוה", en: "High tom" },
  { id: "cymbal", he: "מצילה", en: "Cymbal" },
  { id: "rim", he: "רים", en: "Rim" },
  { id: "cowbell", he: "קאובל", en: "Cowbell" },
  { id: "clave", he: "קלאווה", en: "Clave" },
  { id: "conga-low", he: "קונגה נמוכה", en: "Low conga" },
  { id: "conga-mid", he: "קונגה", en: "Conga" },
  { id: "conga-hi", he: "קונגה גבוהה", en: "High conga" },
  { id: "shaker", he: "מרקס", en: "Maraca" },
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

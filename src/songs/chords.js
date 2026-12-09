// MusicBox — chord parsing and transposition for song sheets.
// Songs are authored in ChordPro-ish form: "[Dm]hello [A7]world" — chord
// markers embedded in the lyric line. parseLine splits a line into the clean
// lyric plus chord anchors (character index into the lyric), which the view
// places by measured pixel width (bidi-proof, font-proof).

const LINE_RE = /\[([^\]]+)\]/g;

export function parseLine(text) {
  const chords = [];
  let lyric = "";
  let last = 0;
  let m;
  LINE_RE.lastIndex = 0;
  while ((m = LINE_RE.exec(text))) {
    lyric += text.slice(last, m.index);
    chords.push({ pos: lyric.length, chord: m[1] });
    last = LINE_RE.lastIndex;
  }
  lyric += text.slice(last);
  return { lyric, chords };
}

const SHARPS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLATS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const TO_INDEX = {
  C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4,
  "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10,
  Bb: 10, B: 11, Cb: 11,
};
// Root + optional suffix (m, maj7, sus4, dim, add9, 7...) + optional /bass.
const CHORD_RE = /^([A-G][#b]?)([^/]*)(\/([A-G][#b]?))?$/;

function transposeRoot(root, semitones, preferFlats) {
  const idx = TO_INDEX[root];
  if (idx == null) return root;
  const next = ((idx + semitones) % 12 + 12) % 12;
  return (preferFlats ? FLATS : SHARPS)[next];
}

/** Transpose one chord symbol; keeps the original's sharp/flat spelling. */
export function transposeChord(chord, semitones) {
  const m = CHORD_RE.exec(chord.trim());
  if (!m) return chord;
  const preferFlats = m[1].includes("b") || (m[4] ?? "").includes("b");
  const root = transposeRoot(m[1], semitones, preferFlats);
  const bass = m[4] ? "/" + transposeRoot(m[4], semitones, preferFlats) : "";
  return root + m[2] + bass;
}

/** Transpose every chord marker in a raw authored line. */
export function transposeLine(text, semitones) {
  if (!semitones) return text;
  return text.replace(LINE_RE, (_, chord) => `[${transposeChord(chord, semitones)}]`);
}

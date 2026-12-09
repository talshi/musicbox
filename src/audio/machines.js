// Curated drum-machine instruments for smplr's DrumMachine.
//
// Why this exists: smplr maps every sample in a machine's dm.json to a MIDI
// note starting at 36. The TR-808 lists 116 knob variations, so groups past
// index 91 land above MIDI note 127 and silently play nothing — which is why
// the TR-808's high and low toms were dead while every other pad worked.
// We fetch the machine's dm.json ourselves, keep one sample per instrument
// group, and hand smplr a curated instrument object. Every pad resolves
// under the MIDI cap, and loading drops from ~116 files to ~16.

const DM_BASE = "https://smpldsnds.github.io/drum-machines";

const instrumentCache = new Map();

export function fetchMachineInstrument(name) {
  if (!instrumentCache.has(name)) {
    instrumentCache.set(name, loadInstrument(name));
  }
  return instrumentCache.get(name);
}

async function loadInstrument(name) {
  const url = `${DM_BASE}/${encodeURIComponent(name)}/dm.json`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to load drum machine "${name}": HTTP ${res.status}`);
  }
  const json = await res.json();
  const samples = [];
  const groupNames = [];
  const nameToSampleName = {};
  const sampleGroupVariations = {};
  for (const sample of json.samples) {
    const separator = sample.includes("/") ? "/" : "-";
    const base = sample.split(separator)[0];
    if (groupNames.includes(base)) continue; // first variation per group only
    groupNames.push(base);
    samples.push(sample);
    nameToSampleName[base] = sample;
    nameToSampleName[sample] = sample;
    sampleGroupVariations[base] = [sample];
  }
  return {
    baseUrl: url.replace("/dm.json", ""),
    name,
    samples,
    groupNames,
    nameToSampleName,
    sampleGroupVariations,
  };
}

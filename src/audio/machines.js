// Curated drum-machine instruments for smplr's DrumMachine.
//
// Why this exists: smplr maps every sample in a machine's dm.json to a MIDI
// note starting at 36. The TR-808 lists 116 knob variations (paths like
// "tom-hi/ht00"), so groups past index 91 land above MIDI note 127 and
// silently play nothing — which is why the TR-808's high and low toms were
// dead while every other pad worked. For those directory-style variations
// we keep one sample per instrument group. Machines with flat dash names
// (LM-2, Casio-RZ1, MFB-512) use each name for a distinct sound — conga-l,
// conga-m and conga-h are three different pads — so their lists pass
// through untouched. Net effect: every pad resolves under the MIDI cap,
// and the TR-808 loads 16 files instead of 116.

const DM_BASE = "https://smpldsnds.github.io/drum-machines";

const instrumentCache = new Map();

// Local acoustic packs: one-shot samples vendored in the repo under
// samples/<pack>/ (slot name = file name, ogg + m4a per slot). Built into
// the same instrument shape smplr's DrumMachine uses for its drum machines,
// so loading, CacheStorage caching and playback behave exactly like the
// streamed machines. The default base resolves from this module's own URL,
// so samples load from the site root no matter which page (app, /tests/
// harness) asked for the instrument.
export function localPackInstrument(pack, baseHref = new URL("../../", import.meta.url).href) {
  const nameToSampleName = {};
  const sampleGroupVariations = {};
  for (const name of pack.samples) {
    nameToSampleName[name] = name;
    sampleGroupVariations[name] = [name];
  }
  return {
    baseUrl: new URL(`${pack.local}/`, baseHref).href,
    name: pack.id,
    samples: [...pack.samples],
    groupNames: [...pack.samples],
    nameToSampleName,
    sampleGroupVariations,
  };
}

export function fetchMachineInstrument(name) {
  if (!instrumentCache.has(name)) {
    instrumentCache.set(name, loadInstrument(name).catch(error => {
      instrumentCache.delete(name); // a retry must not reuse a rejected promise
      throw error;
    }));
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
    nameToSampleName[sample] = sample;
    if (!sample.includes("/")) {
      samples.push(sample); // flat name = a distinct sound, keep it
      continue;
    }
    const base = sample.split("/")[0];
    if (groupNames.includes(base)) continue; // knob variation, keep first only
    groupNames.push(base);
    samples.push(sample);
    nameToSampleName[base] = sample;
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

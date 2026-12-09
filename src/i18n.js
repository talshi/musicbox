// MusicBox — UI strings and language handling.
// Every user-visible string lives here so a language switch swaps the whole UI.

export const STRINGS = {
  he: {
    appTitle: "MusicBox",
    navPiano: "פסנתר",
    navDrums: "תופים",
    navPads: "פדים",
    loadingPack: "טוען סאונדים…",
    settingPack: "חבילת סאונדים",
    settingPackHint: "סגנון הקיט של הפדים",
    settingPadShortcutsHint: "Z X C V שורה תחתונה, עד 1 2 3 4 שורה עליונה",
    settingPadColors: "צבעי פדים",
    settingPadColorsHint: "כל כלי בצבע משלו",
    comingSoon: "בקרוב",
    loadingSamples: "טוען דגימות פסנתר…",
    startPlaying: "אפשר לנגן",
    samplesReady: (loaded, total) => `${loaded} מתוך ${total} דגימות`,
    tooltipVolume: "עוצמה",
    tooltipRecord: "הקלטה",
    tooltipStopRecording: "עצירת הקלטה",
    tooltipPlay: "ניגון הטייק",
    tooltipStopPlaying: "עצירת הניגון",
    takeHits: "פעימות",
    navMetronome: "מטרונום",
    navSongs: "שירים",
    songsBack: "חזרה לרשימה",
    songsFontDown: "הקטנת גופן",
    songsFontUp: "הגדלת גופן",
    metronomeStart: "התחל",
    metronomeStop: "עצור",
    metronomeTap: "טאפ",
    tooltipSustain: "דוושת סוסטיין",
    tooltipSettings: "הגדרות",
    settingsTitle: "הגדרות",
    settingVolume: "עוצמה",
    settingReverb: "הדהוד (ריוורב)",
    settingReverbHint: "אקולסטיקה של אולם קונצרטים",
    settingVelocity: "עוצמה לפי מיקום המגע",
    settingVelocityHint: "נגיעה בתחתית הקליד מנגנת חזק יותר",
    settingLabels: "שמות תווים על הקלידים",
    settingShortcuts: "קיצורי מקלדת",
    settingShortcutsHint: "A מנגן את הדו השמאלי על המסך; Z/X מזיזים אוקטבה",
    settingKeyColors: "מקלדת צבעונית",
    settingKeyColorsHint: "טבעת צבע קבועה לכל תו, כמו מדבקה",
    settingFiveFinger: "עמדת חמש אצבעות",
    settingFiveFingerHint: "מספרים 1-5 על חמשת התווים מהדו שעל המסך",
    settingMiddleC: "סימון דו אמצעי",
    settingMiddleCHint: "נקודה כחולה על הדו האמצעי",
    labelsOff: "ללא",
    labelsLatin: "C D E",
    labelsHebrew: "דו רה מי",
    settingLanguage: "שפה / Language",
    advanced: "מתקדם",
    settingLatency: "השהיית שמע (מדידה)",
    latencyHint: "מה שנמדד במכשיר הזה — מתחת ל־20ms מרגיש מיידי",
    latencyValue: (base, output, touch) =>
      `מנוע: ~${base}ms` +
      (output != null ? ` · פלט: ~${output}ms` : "") +
      (touch != null ? ` · מגע→צליל: ~${touch}ms` : ""),
    latencyNotMeasured: "יגע בקליד כדי למדוד",
  },
  en: {
    appTitle: "MusicBox",
    navPiano: "Piano",
    navDrums: "Drums",
    navPads: "Pads",
    loadingPack: "Loading sounds…",
    settingPack: "Sound pack",
    settingPackHint: "The kit style of the pads",
    settingPadShortcutsHint: "Z X C V bottom row, up to 1 2 3 4 top row",
    settingPadColors: "Pad colors",
    settingPadColorsHint: "Each instrument in its own color",
    comingSoon: "Soon",
    loadingSamples: "Loading piano samples…",
    startPlaying: "Start playing",
    samplesReady: (loaded, total) => `${loaded} of ${total} samples`,
    tooltipVolume: "Volume",
    tooltipRecord: "Record",
    tooltipStopRecording: "Stop recording",
    tooltipPlay: "Play take",
    tooltipStopPlaying: "Stop playback",
    takeHits: "hits",
    navMetronome: "Metronome",
    navSongs: "Songs",
    songsBack: "Back to list",
    songsFontDown: "Smaller font",
    songsFontUp: "Bigger font",
    metronomeStart: "Start",
    metronomeStop: "Stop",
    metronomeTap: "Tap",
    tooltipSustain: "Sustain pedal",
    tooltipSettings: "Settings",
    settingsTitle: "Settings",
    settingVolume: "Volume",
    settingReverb: "Reverb",
    settingReverbHint: "Concert-hall acoustics",
    settingVelocity: "Velocity by touch position",
    settingVelocityHint: "Touching the bottom of a key plays harder",
    settingLabels: "Note names on keys",
    settingShortcuts: "Keyboard shortcuts",
    settingShortcutsHint: "A plays the leftmost C on screen; Z/X shift an octave",
    settingKeyColors: "Colored keyboard",
    settingKeyColorsHint: "A fixed color ring per note, like a sticker",
    settingFiveFinger: "Five-finger position",
    settingFiveFingerHint: "Numbers 1-5 on the five notes from the C on screen",
    settingMiddleC: "Middle C marker",
    settingMiddleCHint: "A blue dot on Middle C",
    labelsOff: "Off",
    labelsLatin: "C D E",
    labelsHebrew: "דו רה מי",
    settingLanguage: "Language / שפה",
    advanced: "Advanced",
    settingLatency: "Audio latency (measured)",
    latencyHint: "Measured on this device — under 20ms feels instant",
    latencyValue: (base, output, touch) =>
      `engine: ~${base}ms` +
      (output != null ? ` · output: ~${output}ms` : "") +
      (touch != null ? ` · touch→sound: ~${touch}ms` : ""),
    latencyNotMeasured: "Touch a key to measure",
  },
};

const LANG_KEY = "musicbox:lang";

export function getLanguage() {
  const saved = localStorage.getItem(LANG_KEY);
  return saved === "en" ? "en" : "he";
}

export function setLanguage(lang) {
  localStorage.setItem(LANG_KEY, lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "he" ? "rtl" : "ltr";
}

export function t(key, ...args) {
  const value = STRINGS[getLanguage()][key];
  return typeof value === "function" ? value(...args) : value;
}

// Revised lessons have separate IDs so the old guided-only results and
// checkpoints remain in local history without counting toward the new exercises.
export const LESSONS = [
  { id: 'middle-c-v2', title: 'lessonMiddleC', goal: 'lessonMiddleCHint',
    guided: [60], transfer: [72], challenge: 'lessonMiddleCChallenge', rangeEnd: 76 },
  { id: 'do-re-mi-v2', title: 'lessonDoReMi', goal: 'lessonDoReMiHint',
    guided: [60, 62, 64, 62, 60], transfer: [64, 62, 60] },
  { id: 'five-fingers-v2', title: 'lessonFive', goal: 'lessonFiveHint',
    guided: [60, 62, 64, 65, 67], transfer: [67, 65, 64, 62, 60], fingers: true },
  { id: 'morning-walk-v2', title: 'lessonWalk', goal: 'lessonWalkHint',
    guided: [60, 64, 67, 64, 62, 65, 64, 60], transfer: [60, 64, 67, 62, 60] },
  { id: 'steady-beat', title: 'lessonBeat', goal: 'lessonBeatHint',
    guided: [60, 62, 64], transfer: [64, 60, 62], beat: true },
  { id: 'three-note-tune', title: 'lessonTune', goal: 'lessonTuneHint',
    guided: [60, 62, 64, 62, 60], transfer: [64, 64, 62, 64, 60] },
];

export const NOTE_LABELS = {
  he: { 60: 'דוֹ', 62: 'רֶה', 64: 'מִי', 65: 'פָה', 67: 'סוֹל', 72: 'דוֹ' },
  en: { 60: 'C', 62: 'D', 64: 'E', 65: 'F', 67: 'G', 72: 'C' },
};

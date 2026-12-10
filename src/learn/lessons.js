// Original exercises. MIDI note numbers refer to the middle octave (C4 = 60).
export const LESSONS = [
  { id: 'middle-c', title: 'lessonMiddleC', hint: 'lessonMiddleCHint', notes: [60] },
  { id: 'do-re-mi', title: 'lessonDoReMi', hint: 'lessonDoReMiHint', notes: [60,62,64,62,60] },
  { id: 'five-fingers', title: 'lessonFive', hint: 'lessonFiveHint', notes: [60,62,64,65,67,65,64,62,60] },
  { id: 'morning-walk', title: 'lessonWalk', hint: 'lessonWalkHint', notes: [60,64,67,64,62,65,64,60] },
];

export const NOTE_LABELS = {
  he: { 60: 'דו', 62: 'רה', 64: 'מי', 65: 'פה', 67: 'סול' },
  en: { 60: 'C', 62: 'D', 64: 'E', 65: 'F', 67: 'G' },
};

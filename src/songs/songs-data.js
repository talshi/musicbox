// MusicBox — built-in song sheets. Every song here is public domain or
// traditional (verified per song below); the chord arrangements are our own
// simple harmonizations. Copyrighted lyrics are never shipped in the repo —
// personal songs live in the user's browser only.
//
// Format: lines use embedded markers — "[Dm]word [A7]word" — parsed by
// chords.js. lang picks the line direction ("he" = RTL, "en" = LTR).

export const SONGS = [
  {
    id: "hava-nagila",
    lang: "he",
    title: "הבה נגילה",
    artist: "מסורתי (נחלת הכלל)",
    sections: [
      {
        lines: [
          "[Dm]הבה נגילה, [A7]הבה נגילה, [Dm]הבה נגילה ונשמ[A7]חה",
          "[Dm]הבה נגילה, [A7]הבה נגילה, [Dm]הבה נגילה ונשמ[A7]חה",
          "[Dm]הבה נרננה, [A7]הבה נרננה, [Dm]הבה נרננה ונשמ[A7]חה",
          "[Dm]הבה נרננה, [A7]הבה נרננה, [Dm]הבה נרננה ונשמ[A7]חה",
          "[A7]אורו, [Dm]אורו אחים",
          "[A7]אורו אחים בלב שמ[Dm]ח",
          "[A7]אורו אחים בלב שמ[Dm]ח",
          "[A7]אורו אחים בלב שמ[Dm]ח",
          "[A7]אורו אחים, [Dm]אורו אחים, בלב שמ[A7]ח",
        ],
      },
    ],
  },
  {
    id: "david-melech",
    lang: "he",
    title: "דוד מלך ישראל",
    artist: "מסורתי (נחלת הכלל)",
    sections: [
      {
        lines: [
          "[Am]דוד מלך יש[F]ראל, [E7]חי חי וק[Am]יים",
          "[Am]דוד מלך יש[F]ראל, [E7]חי חי וק[Am]יים",
        ],
      },
    ],
  },
  {
    id: "happy-birthday",
    lang: "en",
    title: "Happy Birthday",
    artist: "Public domain (2016 ruling)",
    sections: [
      {
        lines: [
          "[C]Happy birthday to [G7]you",
          "Happy birthday to [C]you",
          "Happy [C7]birthday dear [F]friend",
          "Happy [C]birth[G7]day to [C]you",
        ],
      },
    ],
  },
  {
    id: "amazing-grace",
    lang: "en",
    title: "Amazing Grace",
    artist: "John Newton, 1779 (public domain)",
    sections: [
      {
        lines: [
          "[G]Amazing grace, how [C]sweet the [G]sound",
          "That saved a wretch like [D7]me",
          "[G]I once was lost, but [C]now am [G]found",
          "Was [Em]blind, but [D7]now I [G]see",
        ],
      },
    ],
  },
  {
    id: "twinkle",
    lang: "en",
    title: "Twinkle Twinkle Little Star",
    artist: "Traditional (public domain)",
    sections: [
      {
        lines: [
          "[C]Twinkle, twinkle, [F]little [C]star",
          "[F]How I [C]wonder [G7]what you [C]are",
          "[C]Up above the [G7]world so high",
          "[C]Like a diamond [G7]in the sky",
          "[C]Twinkle, twinkle, [F]little [C]star",
          "[F]How I [C]wonder [G7]what you [C]are",
        ],
      },
    ],
  },
  {
    id: "greensleeves",
    lang: "en",
    title: "Greensleeves",
    artist: "Traditional, 16th century (public domain)",
    sections: [
      {
        lines: [
          "[Am]Alas, my love, you [C]do me [Dm]wrong",
          "[F]To cast me off dis[E7]courteously",
          "[Am]For I have loved you [C]oh so [Dm]long",
          "[F]Delighting [E7]in your com[Am]pany",
        ],
      },
    ],
  },
];

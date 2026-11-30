// Verse boundaries checked against Quran Foundation's public Juz metadata,
// https://api.quran.com/api/v4/juzs on 30 November 2026.
// https://api-docs.quran.com/docs/content_apis_versioned/4.0.0/list-juzs/
// Canonical Uthmani verse numbering; no Arabic verse text is generated here.
const boundaries = [
  [1, 1, 1, 2, 141, 1, 148],
  [2, 2, 142, 2, 252, 149, 259],
  [3, 2, 253, 3, 92, 260, 385],
  [4, 3, 93, 4, 23, 386, 516],
  [5, 4, 24, 4, 147, 517, 640],
  [6, 4, 148, 5, 81, 641, 750],
  [7, 5, 82, 6, 110, 751, 899],
  [8, 6, 111, 7, 87, 900, 1041],
  [9, 7, 88, 8, 40, 1042, 1200],
  [10, 8, 41, 9, 92, 1201, 1327],
  [11, 9, 93, 11, 5, 1328, 1478],
  [12, 11, 6, 12, 52, 1479, 1648],
  [13, 12, 53, 14, 52, 1649, 1802],
  [14, 15, 1, 16, 128, 1803, 2029],
  [15, 17, 1, 18, 74, 2030, 2214],
  [16, 18, 75, 20, 135, 2215, 2483],
  [17, 21, 1, 22, 78, 2484, 2673],
  [18, 23, 1, 25, 20, 2674, 2875],
  [19, 25, 21, 27, 55, 2876, 3214],
  [20, 27, 56, 29, 45, 3215, 3385],
  [21, 29, 46, 33, 30, 3386, 3563],
  [22, 33, 31, 36, 27, 3564, 3732],
  [23, 36, 28, 39, 31, 3733, 4089],
  [24, 39, 32, 41, 46, 4090, 4264],
  [25, 41, 47, 45, 37, 4265, 4510],
  [26, 46, 1, 51, 30, 4511, 4705],
  [27, 51, 31, 57, 29, 4706, 5104],
  [28, 58, 1, 66, 12, 5105, 5241],
  [29, 67, 1, 77, 50, 5242, 5672],
  [30, 78, 1, 114, 6, 5673, 6236],
];

export const QURAN_JUZ = Object.freeze(
  boundaries.map(([number, startSurah, startAyah, endSurah, endAyah, firstOrdinal, lastOrdinal]) =>
    Object.freeze({
      number,
      start: Object.freeze({ surah: startSurah, ayah: startAyah }),
      end: Object.freeze({ surah: endSurah, ayah: endAyah }),
      firstOrdinal,
      lastOrdinal,
      verseCount: lastOrdinal - firstOrdinal + 1,
    }),
  ),
);

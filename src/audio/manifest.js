// Every piece of music lives here. Songs are still placeholders: until a
// `src` is filled in, the generated ambient bed plays instead.
//
// To add a song: drop the files in public/a/ and fill the entry, e.g.
//   prologue: { src: ['a/song1.webm', 'a/song1.mp3'], volume: 0.55,
//               loop: { start: 4.2, end: 92.8 }, fadeIn: 2.5, fadeOut: 2 },
// loop.start / loop.end are seconds (pick zero crossings, see README).
export const songs = {
  prologue: null, // plays under the night prologue (and can carry into the hub)
  mirror: null, // plays in chapter 7
  letter: null, // plays under the letter
};

// The generated ambient bed. Night is low and slow, day is a touch brighter.
export const ambient = {
  night: { volume: 0.2, root: 146.83, chord: [1, 1.5, 2, 2.996], plinks: [2, 2.25, 3, 3.375, 4], filter: 900 },
  day: { volume: 0.16, root: 196.0, chord: [1, 1.26, 1.5, 1.887], plinks: [2, 2.245, 2.52, 3, 3.36], filter: 1500 },
  letter: { volume: 0.18, root: 130.81, chord: [1, 1.5, 1.888, 2.52], plinks: [2, 2.52, 3, 3.776], filter: 800 },
  fade: 3, // seconds to cross between moods
  duckTo: 0.25, // ambient level while a song plays
};

// Per-sound volume trims for the SFX sprite.
export const sfxVolume = {
  default: 0.7, sparkle: 0.6, giggle: 0.8, carhum: 0.6, pad: 0.6, hum: 0.5, whoosh: 0.55, tap: 0.45, boi: 0.75,
};

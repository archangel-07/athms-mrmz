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

// Per-sound volume trims for the SFX sprite (the recordings are loudness-
// matched by scripts/sfx.mjs, so these only set how present each one is).
export const sfxVolume = {
  default: 0.6, tap: 0.4, click: 0.5, plastic: 0.5, fangdrop: 0.45, drawer: 0.5, oven: 0.55, sizzle: 0.45, ding: 0.5, yes: 0.45,
  tile: 0.45, thump: 0.55, fanfare: 0.45, drip: 0.5, curtain: 0.5, tick: 0.55, pad: 0.55, hum: 0.5, chime: 0.45, pour: 0.5,
  ice: 0.5, pop: 0.5, keys: 0.9 /* +6 dB in round 5; the take peaks at -3 dBFS, so 0.9 stays clear of clipping */, shutter: 0.4, pluck: 0.55, sparkle: 0.45, burst: 0.5, complete: 0.5, page: 0.55, handle: 0.5,
  unlock: 0.55, locked: 0.45, whoosh: 0.5, step_wood: 0.24, step_tile: 0.2,
};

# Build plan: Our first year

Deadline: live and phone-tested before Sunday Dec 6, 2026.

## Files
- `index.html`: gate markup (interactive before any 3D loads), HUD (mute, read as text).
- `src/main.js`: gate, passcode check, audio unlock, lazy-loads `src/app.js`.
- `src/app.js`: one render loop; prologue, dawn sweep, hub, hotspots, medallions, lemons, letter, reset.
- `src/gl/dots.js`: scenes render into tiny data targets; one full-screen pass draws the halftone (drift, ripples, sweep, light shafts, auto quality).
- `src/gl/material.js`: the "data" material every prop uses (brightness, depth, hue code, coverage).
- `src/world/props.js`, `apartment.js`, `prologue.js`: everything built in code.
- `src/ui/chapters.js`: each chapter and little thing (3D animation, sheet/note, sound, lemon).
- `src/ui/letter.js`, `src/ui/textview.js`, `src/ui/photos.js`.
- `src/content/copy.js` (all words), `letter.md` (the letter), `media.json` + `kdf.json` (generated).
- `src/audio/manifest.js` (songs + ambient config), `audio.js`, `sprite.json` (generated).
- `scripts/media.mjs` (photos/videos to encrypted WebP/MP4), `scripts/sfx.mjs` (synthesized SFX sprite).
- `props.html`: props-only test page (`/props.html?p=mei`, etc.).

## Phases
1. Skeleton: Vite, Pages workflow, gate + hash, audio unlock, mute, media pipeline.
2. Dot shader + hub with placeholder objects, sway, ripples, phone framing.
3. Props page; every prop through the dot shader for Angelo to approve or flag.
4. Prologue + dawn sweep.
5. Chapters 1 to 4.
6. Chapters 5 to 7, mirror unlock, medallions.
7. Little things, photobooth board with videos, hidden lemons.
8. Letter + reset.
9. Phone/desktop passes, perf, a11y, slop review, copy pass, credits, deploy.

## Cut order if time slips
1. Hidden lemons. 2. Tub water ripples. 3. The four little things. 4. God-ray pass (already using the cheap beams only).
The hub, seven chapters, the unlock and the letter always stay.

## Decisions
- Meshy skipped: it needs a browser sign-in this cloud container can't do. Plushes and tulips are built in code (the brief's fallback).
- Furniture is code-built rounded boxes, no external models.
- SFX are synthesized from scratch (nothing to license). The ambient bed is generated live in Web Audio.
- Photos and videos are encrypted with a key derived from the passcode, because the repo must be public.

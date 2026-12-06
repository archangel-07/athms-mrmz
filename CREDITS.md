# Credits

## Sound effects

Every sound effect is a real recording, cut, cleaned and loudness-matched by
`scripts/sfx.mjs` (the raw downloads stay out of the repo). None of them needs a
credit line; they are listed here so the source and license of each one is on
record. A few sounds are synthesized on purpose (the gate chime, the "locked"
chime, the dawn whoosh, the clock chapter's pad).

| File (as downloaded) | Used for | Source | License |
| --- | --- | --- | --- |
| `vadim_makes_sound-soft-app-button-tap-sound-2-547872` | taps on buttons | Pixabay | Pixabay Content License |
| `freesound_community-light-switch-81967` | clicks, the ring light switching on | Pixabay | Pixabay Content License |
| `freesound_community-lego-piece-pressed-105360` | picking up the fangs | Pixabay | Pixabay Content License |
| `freesound_community-plastic-cup-falling-on-wooden-table-102928` | the loose fang dropping on the nightstand | Pixabay | Pixabay Content License |
| `freesound_community-oven-opening-89905` | the oven door | Pixabay | Pixabay Content License |
| `dragon-studio-steam-hissing-386157` | steam from the oven | Pixabay | Pixabay Content License |
| `freesound_community-oven-timer-complete-43537` | the oven timer ding | Pixabay | Pixabay Content License |
| `roneyfriday-music-box-336285` | brownie reveal, the letterboard "yes" | Pixabay | Pixabay Content License |
| `freesound_community-scrabble-19917` | letterboard tiles | Pixabay | Pixabay Content License |
| `freesound_community-pillow-hit-impact-46376` | plush thumps | Pixabay | Pixabay Content License |
| `freesound_community-thump-cloth-79926` | plush thumps | Pixabay | Pixabay Content License |
| `humordome-fairy-sparkle-451414` | the rose dropping in, all ten found | Pixabay | Pixabay Content License |
| `freesound_community-water-drip-echo-low-pitch-compressed-77315` | tub drips, the bathroom's room tone | Pixabay | Pixabay Content License |
| `freesound_community-opening-shower-curtain-84627` | the shower curtain | Pixabay | Pixabay Content License |
| `freesound_community-windchime1-7065` | mirror chime, the reset | Pixabay | Pixabay Content License |
| `freesound_community-slowly-pouring-water-into-a-glass-103858` | the Bink bottle pouring | Pixabay | Pixabay Content License |
| `freesound_community-tinkling-ice-63585` | ice in the glass | Pixabay | Pixabay Content License |
| `freesound_community-lego-bricks-hitting-each-other-85332` | the Lego tulips clicking together | Pixabay | Pixabay Content License |
| `yzaak-keyboard-sound-satisfying-304411` | the gaming keyboard | Pixabay | Pixabay Content License |
| `malarbrush-camera-flash-204151` | the photobooth strips | Pixabay | Pixabay Content License |
| `liecio-magic-sparkle-190030` | sparkles, the lemon chime, the reset | Pixabay | Pixabay Content License |
| `freesound_community-book-page-turn-104314` | opening the letter | Pixabay | Pixabay Content License |
| `freesound_community-barefoot-steps-on-tile-14815` | footsteps on the bathroom tile | Pixabay | Pixabay Content License |
| `antonld-quiet-room-ambience-with-traffic-outside-120009` | bedroom room tone, the city outside the windows | Pixabay | Pixabay Content License |
| `mixkit-refrigerator-hum-1837` | the kitchen's fridge hum | Mixkit | Mixkit Sound Effects Free License |
| `mixkit-magic-astral-sweep-effect-2629` | gold sparkle (sweep) | Mixkit | Mixkit Sound Effects Free License |
| `mixkit-magic-sparkle-whoosh-2350` | gold sparkle (whoosh) | Mixkit | Mixkit Sound Effects Free License |
| `mixkit-magic-glitter-or-particles-2352` | gold sparkle (glitter) | Mixkit | Mixkit Sound Effects Free License |
| `CLOCKTick_InsJ_Clock-12_Ticking_Multi_LOOP` | the wall clock ticking | gamesounds.xyz (Sonniss GameAudioGDC bundle) | Sonniss GDC license: royalty-free, no attribution required |
| `CLOCKTick_InsJ_Clock-07_Ticking_Single-01` | a single clock tick | gamesounds.xyz (Sonniss GameAudioGDC bundle) | Sonniss GDC license: royalty-free, no attribution required |
| `SHELVE Open Close Soft 01` | the nightstand drawer | gamesounds.xyz (Sonniss GameAudioGDC bundle) | Sonniss GDC license: royalty-free, no attribution required |
| `SBvfe1_Door Handle D 002` | the front door when she comes in | gamesounds.xyz (Sonniss GameAudioGDC bundle) | Sonniss GDC license: royalty-free, no attribution required |
| `wooden floor 1 loop` | footsteps on the wood floors | gamesounds.xyz | royalty-free, no attribution required |

Downloaded but not used: `freesound_community-footsteps-walking-socks-on-carpet-27863`
(Pixabay; the floors here are wood, and the recording was too quiet to cut clean steps from).

Pixabay files keep their downloaded names, which carry the uploader and the
Pixabay id. Files under `freesound_community` are Freesound uploads that
Pixabay re-hosts under its own license. Nothing here is CC BY or of unknown
license.

## Music

The 18 songs belong to their artists and labels. They are used here privately,
only behind the passcode, and are stored encrypted. The list is in
`src/content/songs.json`.

## Fonts

Gaegu, DM Sans and Fraunces (self-hosted through Fontsource), under the SIL Open Font License.

## On the site

The short credit line (`credits` in `src/content/copy.js`) is shown at the bottom of the loading page, in the same size as the loader's text.

## Everything else

- **Ambient bed** (plays only if the songs can't): generated live in Web Audio (`src/audio/audio.js`).
- **3D**: every prop is built in code with three.js. No downloaded models.
- **Libraries**: three.js (MIT), GSAP (Standard "no charge" license), Howler.js (MIT), Vite (MIT), sharp (Apache-2.0).

# athms-mrmz

A small first-anniversary site. A dotted dream of an apartment with a year inside it.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173/athms-mrmz/
npm run build      # static site in dist/
```

Pushing to `main` deploys to GitHub Pages (Settings → Pages → Source: GitHub Actions).
`props.html` is the props-only test page: `/athms-mrmz/props.html?p=mei`.
Add `?q=fixed` to the URL to turn off automatic quality drops (useful for screenshots).

## About the lock (honest version)

The passcode screen is a front door, not a vault.

- The passcode itself is never in this repo. The site ships a salt and a PBKDF2-SHA256 verifier
  (`src/content/kdf.json`, 150k iterations). Anyone patient enough could still brute-force a short code offline.
- Photos and videos are **encrypted** (AES-GCM, key derived from the passcode) before they're committed,
  so browsing this public repo or fetching `/m/*.bin` directly only gets noise. That part is real encryption,
  as strong as the passcode is.
- **Everything else is readable by anyone who opens the repo**: all the text, including the chapter lines
  and the letter in `src/content/letter.md`. Keep that in mind before pasting anything you wouldn't want a
  stranger to read.
- Extra care: `noindex,nofollow` meta, a `robots.txt` that disallows everything, no sitemap, random media
  filenames, EXIF/location stripped, first names only.

## Updating content

- **Words**: `src/content/copy.js`. **Letter**: `src/content/letter.md`, one paragraph per line.
- **Songs**: drop files into `public/a/`, fill the entry in `src/audio/manifest.js`
  (volume, loop points in seconds, fades). Trim loops at zero crossings, e.g.
  `ffmpeg -i in.wav -af "atrim=4.2:92.8,afade=t=in:d=0.02,afade=t=out:st=88.5:d=0.05" out.wav`,
  then encode both `webm` (opus) and `mp3`.
- **Photos/videos**: originals go in `private/raw/` (gitignored, never committed), then
  `PASSCODE=... node scripts/media.mjs`. The script refuses to run if the passcode doesn't match.
- **Sound effects**: `node scripts/sfx.mjs`.

## Loading and performance (round 3)

The first-click hang was first-use GPU work: shader compile and link, geometry and
texture upload, the bloom targets. All of it now happens behind the loading screen,
before the passcode (`prepare()` in `src/walk/app.js`):

1. Build and sample the apartment and the hallway (in slices, so the loader keeps drawing).
2. Build the close-up dot layer for every story (kept hidden until that story opens).
3. `compileAsync` every material with everything visible, for both looks (dots and
   classic), with the bloom buffer bound; a `fenceSync` / `clientWaitSync` poll covers
   browsers without `KHR_parallel_shader_compile`.
4. Draw every chunk and mesh once, hidden, 24 per frame, and `initTexture` every texture.
5. One frame through the full bloom chain for each scene.

Then the loader fades (1.2 s) into the login. After the passcode only the start remains.

Other changes: a tap tests a ray against each target's bounding sphere plus the walls and
floor, not the 600 meshes. Pixel ratio caps at 2 (desktop) and 1.5 (phones). Bloom runs at
half resolution and is skipped after two seconds of frames over 22 ms (back after five
seconds under 15 ms). Quality Auto still steps density, then resolution, down and up.

Check: `OFY_PASS_FILE=<file outside the repo> node scripts/check-layout.cjs` (dev server
running) opens every story, lemon and setting and fails if `renderer.info.programs`
grew past the warm-up. It also checks the phone sheet, the desktop panel and the photo frames.

### Before and after

Measured headless in Chromium with SwiftShader (software WebGL, no GPU), so absolute
times are far slower than any real device; compare the columns, not the numbers.
"First click" is the longest frame in the 5 s after opening the first story.

| | Desktop 1440x900 before | after | Phone 390x844 before | after |
|---|---|---|---|---|
| Passcode to walking | 19.1 s | 0.3 to 1.3 s | 4.1 s | 0.14 s |
| Loader (page open to login) | none | 31 s (software GL) | none | 7.9 s |
| First click, longest frame | 717 ms | 433 ms | 217 ms | 117 ms |
| Median frame while walking | 117 ms | 100 ms | 50 ms | 50 ms |
| Shader programs after first click | 11 (compiled on use) | 13 (all at warm-up, no growth) | 11 | 13 |

## Round 4: dots and motion

Dots: one world size (about 1% of the screen height at 1.5 m), plain perspective, a
1.5 px floor; blue-noise spacing (Poisson disc, hard minimum distance). Density per
area: surfaces 1x, props 1.5x, key objects 3x. Desktop about 340k dots (4.1 cm mean
spacing, 1.8 cm dots), phone about 145k (6.6 cm, 2.2 cm).

Heavy dots: `src/walk/onset.js`, spectral flux 60 Hz to 6 kHz, threshold mean + 1.6 x
deviation, 250 ms gap. `node scripts/onsets.mjs private/songs` over all 18 of the
playlist's songs: 1.90 to 3.07 hits a second, median 2.19. Each hit pushes the next of
two critically damped springs (vertical, horizontal) over 0.12 s: peak about 1 s
after, home in about 4.5 s, no overshoot. A hit while the other spring is still out
sends that one home faster. `?debug` logs the hit rate every 15 s.

Every driver is smoothed with the step clamped at 1/30 s (motion, density, dot size,
camera turn rates and the camera's right axis, music on). Prologue: the head turns
about the neck; she steps off his chest before turning; a frame-by-frame check keeps
the heads at least 1 cm clear (5% margin on their radii).

### Round 4: cork board, chairs, clicks
- The eight strips on the cork board are point clouds (2.2 mm jittered grid on desktop, 3 mm on phones), built before the warm-up in paper white. After the passcode each decrypted strip is drawn to a small offscreen canvas in memory and only the colors are sent to the GPU, then they fade in. No baked or plain version of a photo is ever written to the repo or the build.
- The strip dots sit 18 mm toward the eye, past the 14 mm lift of the cork's own dots, so the cork never covers a face.
- After the passcode, every story's photos and clips are decrypted one at a time at idle, so opening a story never waits on a download.
- The clock no longer waits for its photos: the hands start right away and the photos join when decoded.
- A second gaming chair sits at the desk, with its own collider.
- First-click pass (`EXTRA='&pts=40000' node scripts/check-layout.cjs`) logs max frame, longest task and time to first movement per object. Headless Chromium renders with SwiftShader at about 165 ms a frame, so it can show added stalls but cannot measure 50 ms hitches; check those on a real device.

## Round 4.5: final polish

### Dots
- One world size, 0.9% of the screen height at 1.5 m (`dotW = 0.027 * tan(fov/2)`): about 12.6 px nearest at 1440p, 4.5 px at 4 m, 1.8 px at 10 m, 1.5 px floor. Key objects and characters draw at 70% of it.
- Density per area: surfaces 1.5x, props 2.5x, key objects 5x. In the prologue the people are key (5x) and the two of them get 2.5x on top; doors and fixtures there are props. Budgets: 600k desktop, 290k tablets, 200k phones; the hallway 160k desktop, 110k phones.
- `aC.x` = room + 10 (edge) + 100 x class (0 surface, 1 prop, 2 key). The auto quality tier sets `uThin`; a dot's cutoff is `uDensity * uThin^w` with w = 1 for surfaces, 0.5 props, 0.25 key objects, so surfaces thin first. The density slider (`uDensity`) applies evenly.
- Half-clipped dots: the depth layer now shrinks 1.1 cm along its normals (away from the viewer on two-sided sheets), on top of the 4 cm view push and a slope-scaled polygon offset (4, 8); the dots still lift toward the eye by their radius. A disc centred on a surface stays within its radius of the plane, so it sits wholly in front even at grazing angles. `gl_FragDepth` was not needed.

### Music groups
- Shares: heavy 8% (4% vertical, 4% horizontal), light 17% (one in six glows), camera 3% (yaw and pitch only), regular 72%. Key objects and characters take no heavy or camera drift.
- Regular dots sway on their own phases and directions: three decorrelated low-frequency sines per dot (frequencies and phases from the dot's seeds), 1.5 cm, a little more with the swell.
- Heavy onsets: spectral flux 60 Hz to 1 kHz, K 1.6, 250 ms gap: 2.1 to 2.9 hits/s on all 18 songs (`node scripts/onsets.mjs private/songs`). Each push scales with the onset's strength against the song's typical onset.
- Rests: each accepted onset is a beat. A group that was resting counts it down and sits it out; the hit goes to the other axis first, else the same one if free, else the beat is ignored. After a hit the group rests 1 or 3 beats (random). Checked from `react.log` in the motion audit: rests honoured, repeats only while the other axis rests 3.
- Paths: 30% of heavy dots travel far (14 to 40% of the screen height at their distance), the rest 1.2 to 6%. The path winds around the axis (radius and angle both follow the spring, so 0 is the exact origin), never through its own surface, with depth drift for every heavy dot (far ones most). Springs as before: critically damped, home in 3 to 5 s.
- Few hits: `fall` rises over seconds when the last 10 s give under about 0.9 hits/s and leans the heavy dots on the swell lift (up to 2.6x); `?debug` logs the hit rate per song when the song changes.
- Reduce motion eases the heavy springs home on their own slow smoother (rate 0.9).

### Sparkle
- Objects in the room: `src/walk/sparkle3d.js`, a pool of three point systems (460 gold dots desktop, 260 phones, 4 four-point glints, one core). Positions come from per-dot seeds in the vertex shader, so a burst uploads only a few uniforms. Depth-tested (furniture and walls hide it), additive and above the bloom threshold. It starts at the top of the object's bounding box and spirals up and out, about a third of the screen high at that distance, and fades over 5.2 s. Three variants tied to the three sounds, never the same twice in a row, random rotation and direction. No rings. Compiled in the warm-up (programs 14).
- UI (discovery counter, the letter's yes): the small 2D gold stars from before round 3 (`sparkle()` in `src/lib/fx.js`), no sound.
- Reduce motion: neither, and no sparkle sound.

### Interaction and frames
- Click rules: nothing opens from farther than 3 m (eye to the nearest side of the target's bounding sphere; lemons 2.4 m) or through anything solid. `seen()` casts rays from the eye to four points on the target against every mesh that writes the depth layer (glass and the frosted curtain excepted), ignoring the target's own meshes. Out of reach or hidden: no hover, no label, no reticle tint, and a tap does nothing. `scripts/check-reach.cjs` finds a walkable spot for every object and lemon that picks it, checks none picks beyond 3.3 m, and one through a wall.
- Small stories: a card on the right on wide screens (28% wide, 52 px in, centered vertically) in the lace frame; the camera offset keeps the object in the left two thirds. Phones: a bottom sheet (46% high) with the object above it.
- Enter closes a chapter or a small story once it can close (the same as its button); Esc still works. It is caught in the capture phase and stopped, so it never reaches the look-around lock or the settings, and it leaves other focused controls alone. The hints show "Enter to close".
- Story timing: photos and clips wait hidden (`.photo.is-waiting`, space kept) until `resolvePhoto`. `gallery.reveal(stagger, base)` waits `base` (0.6 s) after the text starts; `gallery.step(i)` shows one (the clock: one per turn). Fangs: no ICAN strip; pick them up, then "give them a shake" (second interaction), then the text, then the photos. Mirror: text first. `scripts/check-timing.cjs` logs animation, text and photo times per story and fails if a photo comes first.
- Lemons: no counter, no "x of 3" anywhere (UI, DOM, aria); progress is still saved. The found note, sparkle and sound stay; the last one says exactly "Omg, how'd you find them all?! 🤫🤗".

### UI placement
- Controls and hints sit at the top left under the discovery counter (58 px down; phones 152 px, under the counter's own row), in the settings look.
- The loader and the login share one lace pattern: `lacePair()` picks a seed and a variant (never the last one, remembered in localStorage) for both.
- Prologue captions on a phone held sideways: one bar sized from the height (at most 22% of it), the Next button beside it.
- Classic look: label and toggle only.

## Round 5: flow and finish

### Controls and fixes
- Joystick: the resting base (and a ring 1.5x its size) takes the thumb itself and stays put; anywhere else on the lower left the base still floats to the thumb. Moves and lifts are heard on the window, so one thumb walks while the other looks. `scratchpad joy5` style check: real CDP touches in 390x844 and 844x390.
- Reach: 2 m (eye to the near side of the target), still with the line-of-sight rays. `scripts/check-reach.cjs` now fails anything picked beyond 2.3 m.
- The first lemon sits on the bedroom bookshelf's third shelf, between the frame and the books (its id stays `desk`, so saved progress still counts).
- Keyboard sound: +6 dB (sprite volume 0.45 to 0.9; the take peaks at -3 dBFS).
- Clock: `boost` on a look multiplies its dots per area on top of its class. The dial: cream face (3x), burgundy ticks and gold glowing hands (5x), a gold rim. While the hands turn the camera glides square to the dial (0.7 m), then back. A story's close-up layer takes no music drift.
- Tab icon: a lily in the lemon icon's style (burgundy, paper disc): `public/favicon.svg`, `favicon-32.png`, `apple-touch-icon.png` (`node scripts/icons.mjs`).

### Heavy dots: tempo-locked
- Beat maps: `node scripts/beatmap.mjs` (needs librosa locally: `pip install librosa`; `BEATMAP_PY` picks the Python) runs `scripts/beatmap.py` on each original in `private/songs/` and writes `src/audio/beatmaps.json`, keyed by the song's opaque file id: meter, first downbeat, median period and every beat time (ms deltas). Numbers only. Meter: the beat-level accent (40-160 Hz energy and onset strength) compared at 2, 3 and 4 beats a bar; 4 unless 3 is clearly stronger; a fast three is read as 6/8 and counted in its two main beats. Overrides by title in `private/beatmap-overrides.json` (`tempo`, `meter`, `offset`).
- Runtime (`src/walk/beat.js`): follows the playing element's `currentTime` through the beat list (binary search), so seeking and song changes stay on the grid. A song without a map falls back to live onsets in 60 to 600 Hz (spectral flux, adaptive threshold, 250 ms gap), counted in fours.
- Groups: the heavy dots (8%) split evenly by a baked random (`aC.w`) into as many groups as the bar has beats. Group k lifts on beat k: rise over max(0.7 s, one beat) with an ease that starts at rest, then floats back down over the rest of its cycle (at least 2 s), home 40 ms before its next turn. If a bar is too short for that, every second (or third) bar.
- Height: a skewed share of the class cap (`aC.z` = 0.05 + 0.95 a^2.5, median about 0.2): surfaces 0.9 m (a counter top, measured 0.895 m), furniture 0.45 m (the couch seat, 0.46 m), key objects 0.10 m (the desk mug, 0.095 m), times the 60 to 600 Hz energy at that beat against the song's running level (at least 35%). Up, or down under a table top; never into its own surface. 30% of each group follow a slow spiral sideways and in depth that depends on the lift alone, so they come down the way they went up.
- Exempt: the prologue's people, the tub's silhouettes, and an open story's close-up layer. Key objects take no camera drift.
- No jumps: the curve starts and ends at rest; a seek, a song change or a hidden tab is carried by an offset that a critically damped spring takes back to zero; a meter change waits until every group is home; pausing fades everything home. `node scripts/check-beat.mjs` checks all of it frame by frame at 60 fps (4/4 and 3/4 grids and every song's map).
- `?debug`: logs map or live, tempo, groups, rise, fall and bars per song. `?debug=range`: rulers at the three caps in front of her, sliders for the caps, a button that holds every group at the top, and the measured counter, couch seat and mug in the console.

### Lace and frames
- One lace renderer for every screen (`src/lib/lacecanvas.js`): a single shared offscreen WebGL canvas draws the dots of whichever lace is revealing, and each lace keeps its own 2D canvas. Dot buffers are cached on the GPU by layout, size and seed (strips and frames use one of four fixed seeds), so reopening a panel uploads nothing.
- The reveal is one uniform: each dot has its own time along the stroke and eases in over 250 ms, the whole lace in about 1.1 s (loader 1.2 s). No per-dot JavaScript.
- Once revealed, the lace is kept as a picture, and the shimmer (about one dot in forty, 30 fps) draws over it. It pauses when the tab or the lace is hidden; with reduce motion nothing redraws. Dot caps by viewport (5,000 to 26,000).
- Frames: the lace is a band 22 px thick, inset 2 px, entirely inside the card's own box (dots that would cross the edge are left out) and the card clips with `overflow: clip`. Padding is 36 px x `--ui-scale` (38 on desktop), at least 1.5x the band. The side panel's strip shows at most 52 px; its padding is 80 px x `--ui-scale`.
- Photos: `object-fit: contain`, width and height from the manifest, nothing cropped or stretched. A card shown wider than its pixels at the screen's pixel ratio swaps to the full size once it has loaded.

### The letter
- Full screen. Big lace (a new layout each time), the page on the left half, and on the right half a collage of every chapter photo and video (`src/ui/collage.js`): a grid of mixed tiles (wide, tall, big, strips three rows tall), 8 px gaps, rounded corners, a faint plum veil, shuffled by a fresh seed each time. It drifts up at 24 px/s and loops without a seam (the grid is laid out twice; the scroll wraps after one copy). Phone upright: the collage fills the screen at 35%, the page is paper. Phone sideways: the split, with smaller tiles.
- Nothing decrypts before the first line of the letter shows. Then tiles within 60% of a screen of the view load through a queue (three at a time), each with its own object URL, revoked when the tile drifts that far out again. Only on-screen videos play (muted, inline, looping), at most six at once on a touch screen. `window.__collage` counts live URLs.

### Ripples, entry cloud, dawn, sparkle
- Drag wake: while she drags (not in pointer lock), the point under the finger on the walls and floor is added to a 24-point path in the world (`uPath`, each point with its time). The shader takes, per dot, the nearest point on each segment (time interpolated), runs a traveling crest out from it and keeps the strongest, so it is one smooth wave along the whole path that keeps spreading and fading after release. A sphere around the live path (`uPathBox`) skips everything else.
- Entry cloud: a room's dots start on a small lumpy ball in the middle of the room (`uRoomC`) and fly home, glowing a little until they settle. Stateless; reduce motion skips it.
- Dawn: the hallway's dots drift up with a slow curl, shrink and fade, each on its own delay (`uLeave`), while the living room gathers from its ball. Both scenes are drawn into the same frame (the room, then the hallway's last dots over it), about 2 s, no wipe. Reduce motion keeps the plain fade.
- 3D sparkle: the four-point star glints are now small round twinkles; the spiral column, the core and the three variants are unchanged.

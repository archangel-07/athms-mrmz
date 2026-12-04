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

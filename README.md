# Personal gym coach

One source, two builds:

- `dist/web/`: published as a private Claude artifact. Logs save on the device and sync to a private area only the owner can read.
- `dist/gym-coach-offline.html`: the same app in one file. Works without internet. Data stays in that browser, so use Settings > Back up.

Progress photos stay in the browser of the device that added them, in both builds.

## Build and test

    node tools/build.js                 # writes dist/
    node test/engine.test.js            # coaching rules
    npx http-server dist/web -p 8099    # then, in another terminal:
    node test/e2e.js http://localhost:8099/index.html all 390 844
    node test/e2e.js http://localhost:8099/index.html all 1280 860

The browser tests need Playwright and Chrome (set `PLAYWRIGHT` and `CHROME` to their paths).

## Where things are

- `src/data.js`: exercises, programme, roadmap phases, starting profile
- `src/engine.js`: progression, time estimates, rescheduling, records, fatigue, monthly report
- `src/figure.js`, `src/poses.js`, `src/viewer.js`: the 3D figure, the 32 movements, the player
- `src/store.js`: saving, sync, photos
- `src/app.js`, `src/charts.js`, `src/style.css`: screens
- `assets/CREDITS.md`: licences
- `tools/hero.py`: models and renders the home page pictures (needs `pip install bpy pillow`; usage is at the top of the file). Save them as `assets/hero-<upper|lower>-<phone|wide>.webp`
- `tools/muscles.py`: where each muscle sits on the 3D figure. After changing it, rebake the figure, then build: `python3 tools/bake.py <mpfb2 data folder from the anny package> assets 2048`

## Hosted copy (outside Claude)

`node tools/build.js` also writes `docs/`, a static site for GitHub Pages: its own icon, full screen, opens without signal (`src/site/sw.js`), log kept only on the phone. It contains no personal details. Those live in `private/me.js`, which is never committed and only goes into the private Claude copy. After a change, build, commit and push. Phones pick up the new version the next time the app is closed and opened.

Test it with `node test/site.js <url of docs/> <url of dist/web/index.html>`.

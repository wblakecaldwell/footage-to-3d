# Lake Bled, Slovenia: 3D model from the fly-by

[![Lake Bled, Slovenia: v1 model of the island and its church](images/v1-hero.jpg)](https://blakecaldwell.net/footage-to-3d/lake-bled/versions/v1/)

### [▶ Fly around the model in your browser](https://blakecaldwell.net/footage-to-3d/lake-bled/explore/)

Seven looping fly-by tours (or the full tour) at any speed, weather and time of day, preset camera views, and a switch between the hand-built v1, the photogrammetry v2, the Gaussian-splat v3 and v4 (the default: clean buildings painted with the video, splat trees). Drag to orbit and scroll to zoom at any time. The original v1 viewer is still at [versions/v1](https://blakecaldwell.net/footage-to-3d/lake-bled/versions/v1/).

A 3D model of the island and its church in Lake Bled, Slovenia, built only from `source/bled-fly-by.mp4` (a 4 min 52 s drone orbit). No maps, photos or existing models are used.

## Layout

```
bled-video/repo/lake-bled/
├── README.md            this file, plus the version log below
├── source/              shared inputs, never edited
│   ├── bled-fly-by.mp4  (not in git)
│   └── frames/          stills, one every 5 s
├── viewer/            shared explorer source: fly-by tours + model switcher (src/flights.js, src/models.js)
├── explore/           built explorer page, served on the site (npm run build in viewer/)
│   ├── splat.js         the splat renderer (Spark), loaded only for splat models
│   └── models/          v2.glb (photogrammetry), v3-*.spz + v3.json (splats), v4-buildings.glb (painted buildings), v2-backdrop.webp (360° shore); each also as *.js for file:// pages
├── tools/               scripts shared by all versions
│   ├── new-version.sh   copy the latest version's model into a new numbered folder
│   ├── build.sh         build viewer, render presets, export GLB, make comparisons
│   ├── compare.sh       video frame vs render, side by side
│   └── extract-frames.sh
├── versions/
│   ├── v1/              hand-built three.js model
│   ├── v2/              photogrammetry: model/prepare (clean + align), model/backdrop (360° shore from the frames)
│   ├── v3/              Gaussian splats: splat/dataset (frames + poses for Brush), splat/prepare (crop, align, compress)
│   └── v4/              painted buildings: model/src/buildings.js (shapes), model/measure (top view), model/bake (paint the frames on)
│       ├── NOTES.md     what changed, what's still wrong
│       ├── version.json parent version and date
│       ├── model/       source (src/scene.js geometry, src/main.js viewer + cameras)
│       └── out/         generated, not in git: island-viewer.html, island.glb, renders/, compare/
```

## Workflow

```bash
tools/new-version.sh tree-detail      # creates versions/vN (next number) from the latest version
# edit versions/vN/model/src/scene.js ...
tools/build.sh                        # builds the latest version into its out/
open versions/vN/out/island-viewer.html
```

- `tools/build.sh versions/v1` rebuilds any older version.
- Keep the camera presets in `src/main.js` stable between versions so the `out/compare/` images line up. `tools/compare.sh` maps each preset to a timestamp in the video.
- Rendering uses the installed Google Chrome, headless (`puppeteer-core`).
- The video has no compass, so "east" in the code means the residence end of the island.

## Version log

| Version | Date | Summary |
|---|---|---|
| v1 | 2026-12-05 | First Lake Bled, Slovenia model: terrain, church and tower, residence, staircase, quay, shed, trees, lake. Checked against 4 video viewpoints. |
| v2 | 2026-12-05 | Photoreal: Apple Object Capture on 1072 frames, reconstructed lake removed, auto-aligned to v1 (footprint overlap 0.75), 360° shore backdrop projected from the frames with the solved camera poses. Checked against the same 4 viewpoints. |
| v3 | 2026-12-05 | Gaussian splats trained with Brush on the same frames and v2's camera poses, cropped to the island, rendered with Spark and re-tinted for weather and time of day. Held-out frames render almost like the video; views closer than the drone flew break up. |
| v4 | 2026-12-05 | Painted buildings: clean shapes for the church, tower (spire turned to a profile measured on the video), presbytery and residence, fitted to the photogrammetry and checked against the frames, with all 1072 frames painted onto them. v3's splats stay for the trees and ground and are cut away where the buildings stand. The new default. |

## Explorer (fly-by tours and model switcher)

`viewer/` builds one page, `explore/index.html`, that works for every model version:

- **Tours** are defined in `viewer/src/flights.js` as camera paths in the shared Lake Bled frame (metres, Y up, "east" = residence end). Every tour is a closed loop at constant speed: `pos(1)` equals `pos(0)` with the same heading, so picking one tour plays it forever with no seam. To add one, give `loop()` a ring of `[position, lookAt]` keyframes. `node seam-check.mjs` checks every tour's seam against its smoothest frame.
- **Speed:** the panel's Tour speed chips (or the `-` and `+` keys, or `?speed=2` in the URL) play tours from 0.5× to 3×; the choice is remembered. The glide to a tour's start always runs at normal pace.
- **Videos:** `node render-videos.mjs` renders each tour as a 1080p, 30 fps MP4 that loops seamlessly (frame i is t = i / N), into `videos/` (not committed; about 10 to 15 MB each). Options: `--w`, `--h`, `--fps`, `--crf`, `--speed` (2 renders a tour in half the time, still a seamless loop), `--time`, `--weather`, `--model`, and tour ids to render only some.
- **Models** are listed in `viewer/src/models.js`. v1 is built from its own code. v2 is `explore/models/v2.glb`, already aligned to the shared frame, with `photoreal: true` (reflective lake, the texture shown as photographed light and re-tinted by weather; see `viewer/src/photoreal.js`) and a `backdrop` (the 360° shore). How v2 is made is in `versions/v2/NOTES.md`. v3 is `kind: 'splat'`: `explore/models/v3.json` lists SPZ parts, drawn by Spark from `explore/splat.js` (a separate bundle that shares the page's three.js) and tinted per splat for weather (`viewer/src/splat-entry.js`); see `versions/v3/NOTES.md`. v4 is a glTF (`explore/models/v4-buildings.glb`) with `splats: 'models/v3.json'` and `splatCuts` (boxes, from the building shapes, where splats are hidden); see `versions/v4/NOTES.md`. The build also writes every model file as a `.js` copy holding a data URL, so the page works when opened straight from disk.
- **Checks:** `node clearance-check.mjs` reports how close every tour gets to each model's surfaces; `node compare-video.mjs v2` puts video frames beside the explorer at the same camera presets (both need `python3 -m http.server 8791` running at the repo root).
- **Weather and time of day** live in `viewer/src/weather.js` and are two separate settings. Time of day is an hour from 4:30 to 23:30 on a summer sun path; "As filmed" (about 18:54) reproduces the light in the footage. Presets: dawn, morning, midday, as filmed, golden hour, blue hour and night. Weather: clear, mist, overcast, rain and snow. Everything is generated in code: a procedural cloud dome and twilight sky, stars, drifting mist sheets over the water, rain streaks and snowflakes around the camera, snow settling on upward-facing surfaces, wet darkening in rain, lit windows, floodlights and path lamps after dark. Rain, snow, mist and water ripples are driven by a clock that snaps to whole cycles over a tour's length, so rendered videos still loop seamlessly. URL options: `?time=20.15&weather=mist`. `node weather-check.mjs <tour> <t>` renders a times-by-weathers contact sheet into `explore-check/`.
- **Build:** `cd viewer && npm install && npm run build`. `npm run check` renders six frames of every tour plus the UI into `explore-check/` (not committed) for a quick visual check.

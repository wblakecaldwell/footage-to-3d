# Lake Bled, Slovenia: 3D model from the fly-by

![Lake Bled, Slovenia: v001 model of the island and its church](images/v001-hero.jpg)

A 3D model of the island and its church in Lake Bled, Slovenia, built only from `source/bled-fly-by.mp4` (a 4 min 52 s drone orbit). No maps, photos or existing models are used.

## Layout

```
bled-video/repo/lake-bled/
├── README.md            this file, plus the version log below
├── source/              shared inputs, never edited
│   ├── bled-fly-by.mp4  (not in git)
│   └── frames/          stills, one every 5 s
├── tools/               scripts shared by all versions
│   ├── new-version.sh   copy the latest version's model into a new numbered folder
│   ├── build.sh         build viewer, render presets, export GLB, make comparisons
│   ├── compare.sh       video frame vs render, side by side
│   └── extract-frames.sh
├── versions/
│   └── v001-first-pass/
│       ├── NOTES.md     what changed, what's still wrong
│       ├── version.json parent version and date
│       ├── model/       source (src/scene.js geometry, src/main.js viewer + cameras)
│       └── out/         generated, not in git: island-viewer.html, island.glb, renders/, compare/
```

## Workflow

```bash
tools/new-version.sh tree-detail      # creates versions/v00N-tree-detail from the latest version
# edit versions/v00N-tree-detail/model/src/scene.js ...
tools/build.sh                        # builds the latest version into its out/
open versions/v00N-tree-detail/out/island-viewer.html
```

- `tools/build.sh versions/v001-first-pass` rebuilds any older version.
- Keep the camera presets in `src/main.js` stable between versions so the `out/compare/` images line up. `tools/compare.sh` maps each preset to a timestamp in the video.
- Rendering uses the installed Google Chrome, headless (`puppeteer-core`).
- The video has no compass, so "east" in the code means the residence end of the island.

## Version log

| Version | Date | Summary |
|---|---|---|
| v001-first-pass | 2026-12-05 | First Lake Bled, Slovenia model: terrain, church and tower, residence, staircase, quay, shed, trees, lake. Checked against 4 video viewpoints. |

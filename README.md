# Video-to-3D projects

Each subdirectory turns one video into a 3D model. The only reference for each model is its own video.

| Preview | Project | Video | Status | View |
|---|---|---|---|---|
| <a href="lake-bled/"><img src="lake-bled/images/v1-thumb.jpg" width="240" alt="Lake Bled, Slovenia: v1 model"></a> | [Lake Bled, Slovenia](lake-bled/) | Drone orbit of the island and its church | v1 hand-built three.js model; v2 photoreal photogrammetry with a photo backdrop; 7 looping tours, weather and time of day | [Fly-by tours in 3D](https://blakecaldwell.net/footage-to-3d/lake-bled/explore/) · [v1 viewer](https://blakecaldwell.net/footage-to-3d/lake-bled/versions/v1/) |

## Ground rule: the video is the only reference

No web images, maps, satellite views, floor plans or existing 3D models. Shape, proportions, layout, materials and lighting all come from frames of the source video. When the footage doesn't settle something, the model takes a reasonable guess and the version's `NOTES.md` says it's a guess. Sizes are estimated from proportions within the footage, such as a tower's height against its width, not from published measurements. Most videos have no compass, so each project defines its own directions (for example, "east" in Lake Bled means the residence end of the island).

## Methodology

Every project follows the same loop:

1. **Extract reference frames.** `tools/extract-frames.sh` pulls a still every few seconds into `source/frames/`. For an orbit, that's enough to see every side. Full-resolution crops of key moments are pulled as needed for detail such as windows, roof shapes and trim.
2. **Read the footage.** Contact sheets of the frames give the overall layout: the outline of the land, where each building sits, which way each roof ridge runs, and what is next to what. Because there's no map, layout is worked out from consistency across viewpoints. A feature seen on the left from one side has to appear on the right from the opposite side.
3. **Build a version.** Each attempt is a numbered folder, `versions/vN/`, with its own `model/` source, generated `out/`, a `NOTES.md` (what changed, what is still wrong) and a `version.json` (name, parent version, date). `tools/new-version.sh name` copies the latest version's model so you can start the next one. Old versions are never edited and can always be rebuilt.
4. **Render matching viewpoints.** The viewer defines camera presets that match specific moments in the video (for example `lawn_path` matches 2:20). Keep these presets stable from version to version.
5. **Compare against the footage.** `tools/compare.sh` puts each video frame beside the render from the same preset (`out/compare/*.jpg`, plus a stacked `all_comparisons.jpg`). Mismatches drive the next round of changes, such as a building on the wrong side, a roof turned the wrong way, or a tower too short. Because the presets don't change, you can flip through the compare images of v1, v2 and so on to see progress.

### Modelling approaches

| Approach | Used in | How it works | Trade-off |
|---|---|---|---|
| **Hand-built procedural model** | lake-bled v1 | Terrain, buildings, trees and water are written as code (three.js geometry) from what the frames show. | Easy to edit and stylise. Detail is limited to what's modelled by hand, and proportions are estimates. |
| **Photogrammetry** | lake-bled v2 | About a thousand frames from the orbit go into Apple Object Capture, which reconstructs real geometry and textures and solves every frame's camera pose. The reconstructed water is cut away and the model is aligned to v1's frame automatically; the solved poses then project the frames onto a 360° backdrop of the shore. | True colours and real shapes, best from tour distance. Trees and edges are soft up close, and the backdrop is a single cylinder, so the far shore shows some parallax. |
| Gaussian splatting (option) | — | COLMAP camera poses plus a splat trainer. | Most photoreal fly-throughs, but not a mesh, so harder to edit or export. |

## Tooling

| Tool | Role |
|---|---|
| **ffmpeg / ffprobe** | Read video metadata, extract frames and crops, build contact sheets and side-by-side comparisons. |
| **Node.js + three.js** (0.170) | Model geometry, materials, lighting (sky, sun, shadows) and the interactive viewer. |
| **esbuild** | Bundles each version into one self-contained `island-viewer.html` that opens straight from disk. |
| **puppeteer-core + Google Chrome** | Headless rendering of the camera presets to 1920×1080 PNG, and export of the model to `.glb` with three.js's GLTFExporter. |
| **Apple Object Capture** (RealityKit `PhotogrammetrySession`, macOS 26 + Xcode Swift) | Photogrammetry reconstruction from frames, through a small Swift tool, `tools/objcap/`. |
| **git** | Tracks source, scripts and notes. Videos, extracted capture frames, `node_modules` and generated `out/` folders are ignored (see `.gitignore`). |

Blender and COLMAP aren't required. COLMAP (`brew install colmap`) is the fallback if Object Capture can't handle a scene.

## Requirements and setup

- macOS with Apple silicon (photogrammetry needs it; the three.js pipeline does not)
- Homebrew `ffmpeg`, Node.js 18+, Google Chrome in `/Applications`
- Xcode, for compiling the Object Capture tool

```bash
cd lake-bled
tools/build.sh                                  # build, render and compare the latest version
tools/build.sh versions/v1         # rebuild a specific version
tools/new-version.sh better-trees               # start the next version
tools/publish.sh versions/v1       # copy viewer + previews into the version folder for GitHub Pages
```

## Website

GitHub Pages serves the repo root at https://blakecaldwell.net/footage-to-3d/. `index.html` is the landing page. Each published version has a committed `index.html` (the self-contained 3D viewer) and `preview/` images, created by `tools/publish.sh`. Commit and push to update the site.

## Layout

```
repo/
├── README.md               this file
├── .gitignore              shared rules for every project
└── <project>/              e.g. lake-bled/
    ├── README.md           the project's notes and version log
    ├── source/             the video (not in git) and extracted frames
    ├── tools/              build, render, compare and capture scripts
    └── versions/
        └── vN/
            ├── NOTES.md
            ├── version.json
            ├── model/      source
            ├── capture/    photogrammetry input (not in git)
            └── out/        generated viewer, .glb, renders and comparisons (not in git)
```

### Adding a new video

Create a sibling folder such as `my-video/`, put the video in `my-video/source/`, and copy `tools/` from an existing project. Then update the video path and the preset-to-timestamp list in `tools/compare.sh` and start `versions/v1-…`.

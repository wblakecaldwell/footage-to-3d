# v3 (Gaussian splats)

Parent: v2

## What changed

- The island as Gaussian splats (millions of soft, coloured ellipsoids) trained on the video's own frames, instead of a textured mesh. Trees, roofs and the tower look like the video from tour distance, without v2's melted shapes and icy sheen.
- Training uses [Brush](https://github.com/ArthurBrussee/brush) (v0.3.0, Apache 2.0, runs on the Mac's GPU) and the camera poses Object Capture solved for v2, so there is no separate camera solve. The lens is the one v2's backdrop step calibrated (vertical field of view 42.2°).
- `splat/dataset.mjs` writes the Brush dataset: `transforms.json` (Nerfstudio format) and `init.ply` starting points, which are samples of the v2 mesh in its photo colours plus a lake plane, a ring of shore and a sky dome. Those far points give the training somewhere to put the background, instead of fog around the island.
- `splat/prepare.mjs` turns the result into what the explorer loads:
  - moves the splats into the shared frame with v2's alignment,
  - keeps only the island, using v2's footprint, and drops the trained lake, its mirror image under the water and anything far away,
  - compresses it to SPZ in parts of 2 to 2.5 MB (`explore/models/v3-*.spz`, listed in `v3.json`).
- The committed splats come from a denser run (lower growth threshold, about 975,000 splats on the island, 18 MB), stopped at 25,000 of a planned 50,000 steps. Next to a 30,000-step run with default growth (6 MB) it has fewer needles at mid-range and readable tower windows.
- In the explorer, v3 uses the photoreal lake and v2's photo backdrop. Spark (`@sparkjsdev/spark`) renders the splats and comes in its own script, `explore/splat.js`, which loads only when v3 is picked. The time of day and weather tint every splat. The same per-splat step also darkens them when wet, puts snow on flat upward-facing splats, adds floodlights at night and applies the scene's fog. three.js is now 0.187, which Spark needs.

## Still wrong

- The drone never came closer than about 60 m, so views closer than that (Tower spiral, the top of Staircase climb) break into streaks and needles. v2's mesh holds its shape better up close, though it looks worse.
- The light of the video is baked in even more than in v2. Weather and time of day re-tint it but do not relight it.
- Trained shore and hills splats are dropped. They are full of sky streaks and sun glare, so the shore is still v2's photo cylinder.
- A few faint wisps remain at the waterline around the island.

## Rebuild

```bash
cd lake-bled/versions/v3
node splat/dataset.mjs ../v2/out/full4 ../v2/capture/frames4 out/dataset   # needs v2's Object Capture run
brush_app out/dataset --total-steps 50000 --max-splats 4000000 --sh-degree 1 --growth-grad-threshold 0.00002 \
  --growth-select-fraction 0.2 --growth-stop-iter 30000 --export-every 25000 --export-path out/train2   # about 1 hour to step 25,000
node splat/prepare.mjs out/train2/export_25000.ply
cd ../../viewer && node build.mjs
```

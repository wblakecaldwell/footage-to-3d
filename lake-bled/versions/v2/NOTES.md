# v2 (photogrammetry)

Parent: v1

## What changed

- A photoreal model of the island made by photogrammetry from the video's own frames, with Apple Object Capture (`tools/objcap`, RealityKit `PhotogrammetrySession`) on this Mac. Frames are taken from the first 268 s of the video (the orbit), at 4 per second.
- `model/prepare/` cleans and aligns the result automatically:
  - levels it by fitting a plane to the reconstructed lake surface,
  - removes the reconstructed water (turquoise triangles near the water line) and stray fragments,
  - scales it so the spire tip matches v1's height and rotates it for the best overlap with v1's footprint (the spire is pinned to v1's tower), so every explorer tour and camera view works unchanged,
  - writes `explore/models/v2.glb` (the colour map as WebP, about 3 MB; the explorer only uses the colour map) plus `v2.align.json`, the full transform from Object Capture's frame to the shared frame.
- `viewer/build.mjs` also writes each model file as a `.js` copy holding it as a data URL (for example `explore/models/v2.glb.js`), so the explorer still loads v2 when `index.html` is opened straight from disk (browsers block file:// fetches).
- `model/backdrop/` builds a 360° photo backdrop of the lake shore from the same frames: it uses the camera poses Object Capture solved, calibrates the lens by matching renders of the model against the frames, projects every frame onto a cylinder around the island, keeps the views with the least parallax, and cuts out sky and lake so the explorer's own sky and water show through. Output: `explore/models/v2-backdrop.webp`.
- In the explorer, v2 runs in photoreal mode: the textures are shown as photographed light (no second round of shading), tinted by the time of day and weather; a reflective lake with moving ripples; snow settles and rain darkens the photo surfaces; floodlights at night.

## Still wrong

- Photogrammetry from a 1080p orbit at 60 to 150 m gives soft, blobby trees and rounded roof edges up close; it is best from tour distance.
- The island's underside and the water line are ragged where the reconstructed lake was cut away.
- The backdrop is a single cylinder at one distance, so the shore shows some parallax when the camera moves far from the island.
- The backdrop keeps the video's light: a sun-glare streak and late-afternoon sunshine stay on the hills in every weather (it is tinted and fogged, not relit).
- Hilltops are cut flat where the frames' top edge ran out; one stretch of shore (about 20° wide) the drone never faced is filled by mirroring its neighbour.
- Scale is tied to v1's estimated spire height; the true size is unknown.

## Rebuild

```bash
cd lake-bled/versions/v2
ffmpeg -i ../../source/bled-fly-by.mp4 -t 268 -vf fps=4 -q:v 2 capture/frames4/f_%04d.jpg
swiftc -O ../../tools/objcap/main.swift -o ../../tools/objcap/objcap
../../tools/objcap/objcap capture/frames4 out/full4/ full out/full4/poses.json     # about 15 minutes on an M5 Pro
(cd ../../.. && python3 -m http.server 8791) &                                    # the prepare and backdrop pages need a web server
node model/prepare/prepare.mjs out/full4
node model/backdrop/backdrop.mjs capture/frames4 out/full4/poses.json
cd ../../viewer && node build.mjs
```

# v4 (painted buildings)

Parent: v3

## What changed

- The buildings are clean shapes with the video painted on, instead of splats or a melted mesh. Walls are flat, edges are straight, and the tower keeps its shape up close.
- `model/src/buildings.js` holds the shapes, in the shared frame: the nave, the presbytery, the bell tower and the three parts of the residence. Each is a box with a gable, hip or flat roof.
  - Footprints, rotations and heights were measured on the v2 photogrammetry. `model/measure/` renders its top view and height map; `roofs.mjs` is a partial automatic roof finder.
  - v1's hand-placed buildings were several metres off, so none of them were reused.
  - The tower's top is one turned octagonal profile (`SPIRE_PROFILE`): the bell-shaped dome, the lantern, a small flared roof, then the needle with its knobs and the cross. It was measured on frame 400 against the shaft's known width.
  - Walls reach 4 m below their measured foot, so they meet the ground where it slopes away.
- `model/bake/check.html` draws the shapes' edges over any frame, using the camera poses Object Capture solved for v2. The tower, nave and residence line up within a few pixels across the flight.
- `model/bake/` paints the buildings (`node bake.mjs`, about 25 seconds on the Mac's GPU):
  - Each flat face gets its own patch in a 4096² atlas, at 32 texels per metre. That is a little above the most the video holds: the drone was 60 to 150 m away, which gives 10 to 23 pixels per metre.
  - For every one of the 1072 frames, a texel takes the frame's colour when the building faces the camera and nothing stands in front. The v2 mesh (trees, terrain) and the buildings themselves block the view.
  - Near, head-on views count far more than distant, glancing ones.
  - A second pass keeps only frames that agree with the first pass's average. This stops a tree passing in front, the sky behind the thin spire or a slightly-off pose from being painted on.
  - Faces no frame saw (walls hidden behind trees) take a plain wall, roof or slate colour picked from the video.
- In the explorer, v4 loads `v4-buildings.glb` with the photoreal look (no specular sheen, since the photos already hold the real reflections). It loads v3's splats for everything else, hiding splats inside boxes a little larger than each building (`V4_CUTS` in `viewer/src/models.js`).
- v4 is now the explorer's default model.
- Weather, time of day, floodlights, snow on the roofs, tours and pages opened straight from disk all work as with v3.

## Still wrong

- The paint is only as sharp as the video: about 10 to 23 pixels per metre. Close views (Staircase climb, Tower spiral) are clean in shape but soft in texture.
- Walls hidden behind trees in every frame show a plain colour, and some low walls still carry blurred trees.
- Not modelled, so still splats: the small onion-domed tower, the round chapel by the nave, the shed by the south landing and the small house west of the church.
- The roofs are simple planes, with no dormers or chimneys.
- The light is baked in, as in v2 and v3: weather re-tints it but does not relight it.

## Rebuild

```bash
python3 -m http.server 8791            # at the repo root, for the bake and check pages
cd lake-bled/versions/v4/model/bake
node bake.mjs --step 1 --atlas 4096 --density 32   # writes explore/models/v4-buildings.glb
cd ../../../../viewer && node build.mjs
```

It needs v2's Object Capture output (`versions/v2/out/full4/poses.json`) and frames (`versions/v2/capture/frames4`).

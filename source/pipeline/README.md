# Model and motion pipeline (0.9.0)

Run with Blender as a Python module (`bpy`, Blender 5.x) and Node 22 with `@gltf-transform` and `meshoptimizer`.

- `mocap/`: `mocap.py` tracks a reference video with MediaPipe Pose into JSON (the three Muse Video 2.0 takes are kept here as `.json.gz`); `bake.py -- in.glb out.glb [--rerig]` retargets them to any `mixamorig:` rig facing +X as 14 clips (walk, run, guard, jab, cross, hook, uppercut, kick, block, hit, idle, sneak, pockets, wave). `--rerig` re-skins through a voxel proxy (env `VOX`).
- `parents/`: `make_parent.py -- mum|dad out.glb --stage all` builds Mum or Dad from the CC0 MakeHuman base (mpfb2 data), paints the face from the Nano Banana close-up with MediaPipe face landmarks, dresses them (`outfit.py`, `dress.py`) and renders a check sheet; `export_parent.py -- mum|dad out.glb` joins and exports for `bake.py`.
- `car/make_car.py -- out.glb [--render]`: the family estate in the game's car space (body loft, shut lines, the rear right door as its own piece, lamps laid onto the body, wheel). `src/world/car.ts` swaps it in for the coded body.
- `tools/`: `graft.mjs` (prune clip channels), `pack.mjs` (meshopt pack), inspectors.

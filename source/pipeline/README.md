# Model and motion pipeline (0.9.0)

Run with Blender as a Python module (`bpy`, Blender 5.x) and Node 22 with `@gltf-transform` and `meshoptimizer`.

- `mocap/`: `mocap.py` tracks a reference video with MediaPipe Pose into JSON (the three Muse Video 2.0 takes are kept here as `.json.gz`); `bake.py -- in.glb out.glb [--rerig]` retargets them to any `mixamorig:` rig facing +X as 14 clips (walk, run, guard, jab, cross, hook, uppercut, kick, block, hit, idle, sneak, pockets, wave). `--rerig` re-skins through a voxel proxy (env `VOX`).
- `parents/`: `make_parent.py -- mum|dad out.glb --stage all` builds Mum or Dad from the CC0 MakeHuman base (mpfb2 data), paints the face from the Nano Banana close-up with MediaPipe face landmarks, dresses them (`outfit.py`, `dress.py`) and renders a check sheet; `export_parent.py -- mum|dad out.glb` joins and exports for `bake.py`.
- `car/make_car.py -- out.glb [--render]`: the family estate in the game's car space (body loft, shut lines, the rear right door as its own piece, lamps laid onto the body, wheel). `src/world/car.ts` swaps it in for the coded body.
- `tools/`: `graft.mjs` (prune clip channels), `pack.mjs` (meshopt pack), inspectors.

## 0.9.1: Higgsfield parents and ElevenLabs sound

- `parents_hf/`: the four parents are Higgsfield 3D (Hunyuan) models made from front/side/back views of the Nano Banana sheets.
  `prep.py` (scale, feet on the floor, 60k faces, facing glTF +Z) -> Higgsfield auto-rig (`model_url` = the uploaded file's
  url, `height_meters`) -> `tomixamo.py` (mixamorig: names, turned to face +X) -> `mocap/bake.py` (the 14 clips; it now
  copes with rigs that have no finger bones, and stands the idle/pockets/wave captures up straight) -> `tools/graft.mjs`
  -> `tools/packtex.mjs` (2K textures, meshopt) -> `assets/models/rig/{dad,mum,mum_o,dad_o}.glb`. `look.py` renders checks.
- `sound/sound_prep.py`: trims and levels the ElevenLabs takes, cuts the footstep takes into single steps, closes the
  music loop, and writes the small mp3s in `assets/sound/`. `audio.ts` plays them and falls back to the synthesised
  sounds until they are decoded. Only the title hymn is recorded so far; the other five pieces follow later.

## 0.9.2 (26 Dec 2026): music from ChatGPT

- The five remaining pieces (wonder, tour, office, bully, calm) and the night ambience were made with ChatGPT's sound generation.
- `sound/sound_prep.py` loudness-matches each piece to the ElevenLabs hymn (RMS, soft-limited peaks; calm sits 2 dB and office 1 dB lower) and folds 2.5 s of each piece's end over its start to close the loop.
- `src/audio/audio.ts` MUSIC_FILES lists every recorded piece; `ambience('night')` plays from 20:00.

## 0.9.3 (26 Dec 2026): upright posture, new walk, run and sprint

- Four new Muse Video 2.0 reference takes (Higgsfield, 34 credits): a side-on walk, a jog building to a run and a sprint, an upright standing idle, and getting out of the car and shutting the door. Pose captures are `mocap/{walk2,sprint2,stand2,door2}.json.gz` (`extract.py`).
- `mocap/bake.py` now takes walk, run, sprint (new, 15 clips) and idle from those takes. Side-on video can't see depth, so `square_up()` removes the guessed sideways tilt of the trunk (7 degrees on the walk), `flatten_trunk()` keeps hips, shoulders and head square over the mid-hip and levels the far ear and eye. The idle is stood straight from the ankles.
- Re-baking a game model: `tools/decode.mjs` the shipped GLB, strip its animations (gltf-transform), `bake.py -- in.glb out.glb`, `tools/graft.mjs shipped.glb out.glb grafted.glb`, `tools/pack.mjs`. Done for all three kids and all four parents.
- `src/render/skinned.ts` `straighten()` turns the lower spine every frame so the head sits over the hips: no sideways lean, a forward lean that grows with speed. Sitting and fight moves are left alone; reaching poses keep their forward lean.

## 0.9.4 (28 Dec 2026): clips cleaned up with Neko Animator

- Every clip of the three kids and four parents was measured and fixed with Neko Animator (neko-legends/neko-animation, MIT, pinned 0e694c7; kit and how-to in the project's shared `tools/neko-animator/`), driven over its MCP commands.
- Fixes: feet that dipped below the floor (up to 4.6 cm on the parents' walk and sprint) are raised over those frames; in the standing moves (guard, jab, cross, hook, uppercut, wave) a planted foot that skated is pinned where it stands; the looping clips (walk, run, sprint, block) now meet end to start, so no hitch each cycle. Walk, run, sprint and sneak keep their in-place foot travel: the game moves the body and measures that travel for its speeds.
- Route: Neko `export glb` of the shipped model -> `tools/graft.mjs shipped.glb neko.glb grafted.glb` -> `tools/pack.mjs` (TOL=1e-4 for mum_o). Check result: 308 real faults -> 7, all under 2 cm. The staff models (one clip each) were already clean.

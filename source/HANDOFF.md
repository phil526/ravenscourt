# Ravenscourt: First Day (working title BOARDERS) - handoff

Vertical slice 0.1.0, 25 Dec 2026. Claude link: https://claude.ai/artifact/LUpkVLJfb8UQwez5Pc3MiJ (slug 9dc024a8-241b-4059-b0d1-fb31c0bb7deb).

Stack: three.js 0.170 + TypeScript + Vite 5 + vite-plugin-singlefile -> one dist/index.html. `npm i && npx vite build`. Dev: `npx vite --port 5199`.

## Map
- src/main.ts quality pick (low on Xbox / touch / ?q=low), renderer; ?lineup = character line-up.
- src/game/game.ts story script: title -> select -> scene1 arrival -> roamToDoor -> scene2 Briggs/tour/office -> roamCorridor -> scene3 bullies/mash/Matron -> end card.
- src/game/director.ts cutscene engine (cut/move/wait/task/walk/say/choose, fast skip).
- src/game/player.ts free-roam controller; input.ts keys/pad/touch/Xbox Edge; ui.ts school-themed DOM UI.
- src/world/exterior.ts school + grounds; interiors.ts hall/office/corridor; car.ts family car.
- src/render/chars.ts procedural rigs; build.ts merged geometry builder; post.ts bloom/grade (high only); textures.ts.
- src/audio/audio.ts live Web Audio music + effects (no recorded audio yet).

## Test hooks
`__game.hold = true; await __game.advance(secs)` steps the clock; `__game.jump('door'|'office'|'corridor'|'bully', kid)`. CSS fades are real-time, so held-clock shots can look black mid-fade. tools/play.mjs drives a scripted run with screenshots.

Settings in localStorage 'ravenscourt.settings' only (no save game yet).

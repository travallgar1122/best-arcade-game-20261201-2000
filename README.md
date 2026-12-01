# VOID BLOOM

An original 2D arena wave shooter in vanilla JavaScript and canvas: no libraries, no assets, no network.
You fly a glowing bloomship through waves of spores (Chasers, Splitters, Weavers, Brutes), pick an
upgrade between waves, and chase a high score with combos, grazes, close kills and dash-through kills.

## Controls

- WASD or arrow keys: move
- Mouse: aim
- Hold click or Space: fire
- Shift: dash (brief invulnerability, 2.5 s cooldown shown under the ship)
- 1 / 2 / 3: pick an upgrade between waves
- P pause, M mute, R restart

## Run locally

```sh
node serve.ts          # then open http://localhost:8080
```

Screenshots: `node tools/screenshots.mjs` writes `screenshots/` from `shots.json`.
Entry output: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

Licensed MIT (see LICENSE).

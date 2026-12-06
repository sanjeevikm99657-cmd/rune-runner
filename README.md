# G0426: Rune Runner

A 5-level 2D HTML5 Canvas fantasy action-puzzle game where you collect magical runes to shatter ancient seals and unlock paths through an enchanted world.

## How to Play

Open `index.html` directly in any modern browser (Chrome, Edge, Firefox), or serve the folder with any static HTTP server.

### Controls
- **Move:** `WASD` or `Arrow Keys` (or the on-screen D-pad)
- **Arcane Dash:** `Spacebar` (brief speed burst + invulnerability frames)
- **Restart Level:** `R`
- **Pause / Resume:** `P` or `Esc`
- **Mute / Unmute Sound:** `M`

## Levels
1. **Whispering Glade** — Single-screen training layout with no time pressure (`∞`), 4 runes, and 1 Runic Seal.
2. **Sentinel Courtyard** — Introduces patrolling Shadow Wisps & Arcane Sentinels under a 55s timer (6 runes, 2 seals).
3. **Twin-Gate Sanctum** — Multi-wing temple with rotating guardians and timed Arcane Pulse floor traps (65s timer, 7 runes, 3 seals).
4. **Obsidian Labyrinth** — Four sealed chambers with fast patrols, orbiters, and pulse floors (75s timer, 8 runes, 3 seals).
5. **Heart of the Astral Spire** — Grand finale citadel spiraling clockwise into the Inner Sanctum (90s timer, 10 runes, 4 seals).

## Folder Structure
- `index.html` — Game layout, HUD, and modal overlays
- `styles.css` — Fantasy UI theme and responsive styling
- `js/audio.js` — Zero-dependency Web Audio API sound effects
- `js/levels.js` — All 5 level layouts, seals, runes, blockers, and pulse traps
- `js/renderer.js` — HTML5 Canvas 2D rendering, sprites, and particle effects
- `js/game.js` — Core game loop, collision resolution, and state management

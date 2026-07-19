# Warfront — CONTEXT

## Player-facing terms

- **Arena**: the land battlefield (walkability grid + theme). Players see a camera viewport of the larger map; minimap shows the full arena.
- **HQ (Command Nexus)**: each player's starting fortified headquarters. Unrebuildable — destroy it and that player is eliminated.
- **Mass / Energy**: streaming resources. Extractors and power plants produce income per second; construction and production drain per second. If drain exceeds income + storage, builds stall (slow down) rather than cancel.
- **Mine**: a mass deposit on the map. Build a **Mass Extractor** on it to harvest.
- **Engineer**: construction unit. Places structure blueprints and builds them over time; multiple engineers can assist the same job.
- **Land Factory**: produces combat and support units; can **auto-build** a chosen type whenever idle and resources allow.
- **Research Plant**: works one research project at a time; completed projects unlock units/structures for that player.
- **Fog of war** (optional): terrain and mines stay visible; enemy units are hidden outside friendly vision; previously seen enemy buildings appear as ghosts.

## Match rules

- Free-for-all, 1–6 players (human or AI). Last player with a standing HQ wins.
- Eliminated players lose all remaining units and structures.
- Unit cap per player (default 100, configurable).
- Game speed is a lobby setting (default 1×); typical match length ~15–25 minutes at 1×.

## Arenas

| Id | Name | Theme | Players |
| --- | --- | --- | --- |
| `dustbowl` | Dustbowl | Desert | 1–3 |
| `frostRift` | Frost Rift | Frozen | 2–4 |
| `cinderfields` | Cinderfields | Volcanic | 1–6 |

Mines are scattered randomly inside designated zones each match; spawn positions are symmetric.

## Units and structures (v1)

**Structures:** HQ, Land Factory, Power Plant, Mass Extractor, Defense Tower, Stationary Artillery, Research Plant (+ research unlocks: Heavy Tower, Long-range Artillery).

**T1 units:** Engineer, Scout, Tank, Mobile Artillery.

**Research unlocks:** Heavy Tank, Rocket Truck, Advanced Defense, Advanced Artillery, economy upgrades.

## Technical

- Server tick: **10 Hz** (`TICK_MS = 100`) in `WarfrontRoom` Durable Object
- Sync: action relay + deterministic local reducer (same pattern as Tank Battle)
- Client render: **PixiJS v8** (WebGPU/WebGL), generated textures, LOD by zoom, fog overlay, canvas minimap
- Client **MatchSession**: room WebSocket + action sync + fog vision + audio/FX application (Arena HUD stays in Svelte)
- Package: `packages/warfront`
- Room worker port (local): **8793**
- Vite port (local): **5186**

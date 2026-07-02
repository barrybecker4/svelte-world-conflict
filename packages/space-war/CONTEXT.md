# Space War — CONTEXT

## Player-facing terms

- **Ship**: a player's spacecraft with weapon energy, shield energy, momentum, and rotation.
- **Phaser**: short-range instant beam along ship facing; destroys photons in path.
- **Photon torpedo**: slow projectile affected by planet gravity; double phaser damage.
- **Cloak**: ship invisible to opponents; ghosted to the cloaking player; cannot fire while cloaked.
- **Hyperspace**: teleport to a random safe location (costs energy).
- **Planet**: gravity source; solid surface — slow contact drains shields at 2 units/sec, high-speed impact is fatal.

## Match rules

- 1–10 minute time limit; most kills wins (fewest deaths tiebreak).
- Ships respawn after configurable delay (2–10s) at planet-free locations.
- World wraps at 6000×5000 px; each client sees a viewport centered on their ship.

## Technical

- Server tick: 30 Hz (`TICK_MS ≈ 33.33`)
- Package: `packages/space-war`
- Room worker port (local): 8792
- Vite port (local): 5182

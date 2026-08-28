---
status: accepted
---

# Hole mouth owns drain Y and display warp

Soup-through-Hole is one concept: particles are removed at `holeDrainYMax`, while display remaps hole-column Soup from `holeWarpStartY` down through the gap so 10 Hz snapshots show liquid clearing the mouth. That coupling lived split — `arenaFloor` imported drain/warp constants, `ArenaCanvas` imported `isHoleColumnX` from mpm, and `emitDrain` re-exported Hole helpers.

**Decision:** `holeMouth` is the deep Hole mouth module (column test, drain Y, warp remap, fall/inflow). Presentation goes through `arenaFloor` as a facade (`isHoleColumnX`, `soupCanvasY`, `warpSoupYForHoleDisplay`) and does not import drain/warp constants. Physics (`emitDrain`, SplashSim) imports Hole helpers from `holeMouth` directly. Drop `emitDrain` re-exports of Hole geometry.

**Out of scope:** Steal volume popup near-hole color sampling stays presentation-side.

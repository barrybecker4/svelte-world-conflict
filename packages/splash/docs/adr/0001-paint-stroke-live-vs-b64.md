---
status: accepted
---

# Paint stroke: live buffer vs Occupancy B64

Paint Mode + Power spend used to fork by “is there a host SplashSim?” (`applyPaintToSim` / `paintOnHost` vs `applyPaintToOccupancyState`), with indicator and paint SFX duplicated. AI painted via the sim path mid-tick and never shared that fork with `reduceSplash`.

**Decision:** One Paint stroke module — `applyOccupancyPaint` (live occupancy buffer; no pack; refuses unless `playing`) and `paintOnState` (picks adapter). `paintOnState` uses live buffer only when `getHostSim` is already set; it does not `ensureHostSim` on first paint (pre-tick strokes still go through Occupancy B64). Host `paintOnState` packs Occupancy after the stroke; AI calls `applyOccupancyPaint` on `sim.occupancy` so mid-tick strokes do not pack every cell batch.

**Why not ensureHostSim on paint:** Creating the sim on the first human paint changes hydration timing vs today’s tick-first create; deferred as a separate behavior change.

**Why AI skips paintOnState:** Packing is a sync concern, not stroke rules; tick-end pack already publishes Occupancy with Soup.

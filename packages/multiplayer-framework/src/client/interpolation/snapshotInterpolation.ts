import { lerp, lerpAngle, lerpToroidal, wrapCoord } from '../../shared/game/math';

/** Cap coasting so a long disconnect does not fling entities off-screen. */
const MAX_EXTRAPOLATE_MS = 250;

export interface EntityPose {
    x: number;
    y: number;
    angle: number;
    vx: number;
    vy: number;
}

export interface ProjectilePose {
    id: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
}

export interface PositionSnapshot {
    tick: number;
    entities: Record<number, EntityPose>;
    projectiles: ProjectilePose[];
}

export interface TimedPositionSnapshot {
    state: PositionSnapshot;
    time: number;
}

/** Optional wrapping world for toroidal arenas (e.g. Space War). */
export interface SnapshotWorld {
    width: number;
    height: number;
}

function lerpAxis(a: number, b: number, t: number, size?: number): number {
    return size != null && size > 0 ? lerpToroidal(a, b, t, size) : lerp(a, b, t);
}

function wrapAxis(value: number, size?: number): number {
    return size != null && size > 0 ? wrapCoord(value, size) : value;
}

function lerpProjectiles(
    projectilesA: ProjectilePose[],
    projectilesB: ProjectilePose[],
    t: number,
    world?: SnapshotWorld
): ProjectilePose[] {
    const indexA = new Map<string, ProjectilePose>();
    for (const p of projectilesA) indexA.set(p.id, p);

    return projectilesB.map(pB => {
        const pA = indexA.get(pB.id);
        // New ids snap to B. Games that spawn projectiles at the muzzle (e.g. tank-battle
        // deferring first-tick travel) already place B on the barrel; synthesizing B−v
        // would draw the shot behind the shooter.
        if (!pA) return { ...pB };
        return {
            ...pB,
            x: lerpAxis(pA.x, pB.x, t, world?.width),
            y: lerpAxis(pA.y, pB.y, t, world?.height),
            vx: lerp(pA.vx, pB.vx, t),
            vy: lerp(pA.vy, pB.vy, t)
        };
    });
}

/**
 * Ensure snapshot A has a start pose for every projectile in `next`.
 * Prefer the prior B pose when present (multi-tick burst), else start at `next`
 * (stationary until the following sample advances).
 */
function injectMissingProjectilesIntoA(
    projectilesA: ProjectilePose[],
    prevBProjectiles: ProjectilePose[] | undefined,
    nextProjectiles: ProjectilePose[]
): ProjectilePose[] {
    const indexA = new Map<string, ProjectilePose>();
    for (const p of projectilesA) indexA.set(p.id, p);

    const indexPrevB = new Map<string, ProjectilePose>();
    for (const p of prevBProjectiles ?? []) indexPrevB.set(p.id, p);

    let changed = false;
    const merged = [...projectilesA];
    for (const pNext of nextProjectiles) {
        if (indexA.has(pNext.id)) continue;
        const seeded = indexPrevB.get(pNext.id) ?? { ...pNext };
        merged.push(seeded);
        changed = true;
    }
    return changed ? merged : projectilesA;
}

/** Lerp entity/projectile positions between two position snapshots. */
export function lerpPositionSnapshot(
    a: PositionSnapshot,
    b: PositionSnapshot,
    t: number,
    world?: SnapshotWorld
): PositionSnapshot {
    const entities: Record<number, EntityPose> = {};
    for (const [slotStr, entityB] of Object.entries(b.entities)) {
        const slot = Number(slotStr);
        const entityA = a.entities[slot];
        if (!entityA) {
            entities[slot] = { ...entityB };
            continue;
        }
        entities[slot] = {
            x: lerpAxis(entityA.x, entityB.x, t, world?.width),
            y: lerpAxis(entityA.y, entityB.y, t, world?.height),
            angle: lerpAngle(entityA.angle, entityB.angle, t),
            vx: lerp(entityA.vx, entityB.vx, t),
            vy: lerp(entityA.vy, entityB.vy, t)
        };
    }

    return {
        tick: b.tick,
        entities,
        projectiles: lerpProjectiles(a.projectiles, b.projectiles, t, world)
    };
}

/**
 * Coast entities/projectiles using per-tick velocities for `dtMs` of wall time.
 * `tickMs` converts wall time into fractional simulation ticks.
 */
export function extrapolatePositionSnapshot(
    snapshot: PositionSnapshot,
    dtMs: number,
    tickMs: number,
    world?: SnapshotWorld
): PositionSnapshot {
    if (!(tickMs > 0) || !(dtMs > 0)) return snapshot;
    const ticks = Math.min(dtMs, MAX_EXTRAPOLATE_MS) / tickMs;

    const entities: Record<number, EntityPose> = {};
    for (const [slotStr, entity] of Object.entries(snapshot.entities)) {
        entities[Number(slotStr)] = {
            ...entity,
            x: wrapAxis(entity.x + entity.vx * ticks, world?.width),
            y: wrapAxis(entity.y + entity.vy * ticks, world?.height)
        };
    }

    return {
        tick: snapshot.tick,
        entities,
        projectiles: snapshot.projectiles.map(p => ({
            ...p,
            x: wrapAxis(p.x + p.vx * ticks, world?.width),
            y: wrapAxis(p.y + p.vy * ticks, world?.height)
        }))
    };
}

/**
 * Sample the pose to draw for this frame: lerp within the tick window, then
 * velocity-coast when the next authoritative tick is late.
 */
export function sampleRenderSnapshot(
    a: TimedPositionSnapshot | null,
    b: TimedPositionSnapshot,
    now: number,
    tickMs: number,
    world?: SnapshotWorld
): { snapshot: PositionSnapshot; t: number } {
    if (!a) {
        const overdueMs = now - b.time;
        if (overdueMs <= 0) return { snapshot: b.state, t: 1 };
        return { snapshot: extrapolatePositionSnapshot(b.state, overdueMs, tickMs, world), t: 1 };
    }

    const elapsed = now - b.time;
    if (elapsed < tickMs) {
        const t = Math.max(0, elapsed / tickMs);
        return { snapshot: lerpPositionSnapshot(a.state, b.state, t, world), t };
    }

    return {
        snapshot: extrapolatePositionSnapshot(b.state, elapsed - tickMs, tickMs, world),
        t: 1
    };
}

/** Resolve entity draw pose from authoritative state and optional interpolated positions. */
export function resolveEntityRenderPose(
    entity: { x: number; y: number; angle: number; vx: number; vy: number },
    slot: number,
    positions: PositionSnapshot | null | undefined
): EntityPose {
    const pos = positions?.entities[slot];
    if (!pos) {
        return { x: entity.x, y: entity.y, angle: entity.angle, vx: entity.vx, vy: entity.vy };
    }
    return { x: pos.x, y: pos.y, angle: pos.angle, vx: pos.vx, vy: pos.vy };
}

/** Resolve projectile draw position from authoritative state and optional interpolated positions. */
export function resolveProjectileRenderPos(
    projectile: { id: string; x: number; y: number },
    positions: PositionSnapshot | null | undefined
): { x: number; y: number } {
    const pos = positions?.projectiles.find(p => p.id === projectile.id);
    return pos ? { x: pos.x, y: pos.y } : { x: projectile.x, y: projectile.y };
}

/** Mutable holder updated by the render loop without triggering Svelte reactivity. */
export interface RenderPositionsRef {
    current: PositionSnapshot | null;
}

export function createRenderPositionsRef(): RenderPositionsRef {
    return { current: null };
}

/**
 * Pick snapshot A when a new authoritative tick arrives.
 *
 * Prefer the pose currently on screen so mid-lerp arrivals do not snap back to the
 * previous endpoint (the classic early-arrival "lurch"). Fall back to the prior B,
 * then to the previous authoritative extract.
 */
export function resolveLerpStartSnapshot(
    currentRender: PositionSnapshot | null | undefined,
    previousB: PositionSnapshot | null | undefined,
    fallbackPrev: PositionSnapshot
): PositionSnapshot {
    return currentRender ?? previousB ?? fallbackPrev;
}

/**
 * Advance A/B snapshots for a new tick. Bursts within half a tick window only
 * retarget B so one lerp covers the catch-up instead of stuttering through each tick.
 */
export function advanceRenderSnapshots(args: {
    prevA: TimedPositionSnapshot | null;
    prevB: TimedPositionSnapshot | null;
    currentRender: PositionSnapshot | null;
    fallbackPrev: PositionSnapshot;
    next: PositionSnapshot;
    now: number;
    tickMs: number;
    burstWindowFraction?: number;
    world?: SnapshotWorld;
}): { a: TimedPositionSnapshot; b: TimedPositionSnapshot } {
    const burstFrac = args.burstWindowFraction ?? 0.5;

    if (args.prevA && args.prevB && args.now - args.prevB.time < args.tickMs * burstFrac) {
        const projectiles = injectMissingProjectilesIntoA(
            args.prevA.state.projectiles,
            args.prevB.state.projectiles,
            args.next.projectiles
        );
        const aState =
            projectiles === args.prevA.state.projectiles
                ? args.prevA.state
                : { ...args.prevA.state, projectiles };
        return {
            a: projectiles === args.prevA.state.projectiles ? args.prevA : { state: aState, time: args.prevA.time },
            b: { state: args.next, time: args.prevB.time }
        };
    }

    const start = resolveLerpStartSnapshot(args.currentRender, args.prevB?.state, args.fallbackPrev);
    return {
        a: { state: start, time: args.now },
        b: { state: args.next, time: args.now }
    };
}

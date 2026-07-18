import { lerp, lerpAngle } from '../../shared/game/math';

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
}

export interface PositionSnapshot {
    tick: number;
    entities: Record<number, EntityPose>;
    projectiles: ProjectilePose[];
}

function lerpProjectiles(projectilesA: ProjectilePose[], projectilesB: ProjectilePose[], t: number): ProjectilePose[] {
    const indexA = new Map<string, ProjectilePose>();
    for (const p of projectilesA) indexA.set(p.id, p);

    return projectilesB.map(pB => {
        const pA = indexA.get(pB.id);
        if (!pA) return { ...pB };
        return {
            ...pB,
            x: lerp(pA.x, pB.x, t),
            y: lerp(pA.y, pB.y, t)
        };
    });
}

/** Lerp entity/projectile positions between two position snapshots. */
export function lerpPositionSnapshot(a: PositionSnapshot, b: PositionSnapshot, t: number): PositionSnapshot {
    const entities: Record<number, EntityPose> = {};
    for (const [slotStr, entityB] of Object.entries(b.entities)) {
        const slot = Number(slotStr);
        const entityA = a.entities[slot];
        if (!entityA) {
            entities[slot] = { ...entityB };
            continue;
        }
        entities[slot] = {
            x: lerp(entityA.x, entityB.x, t),
            y: lerp(entityA.y, entityB.y, t),
            angle: lerpAngle(entityA.angle, entityB.angle, t),
            vx: lerp(entityA.vx, entityB.vx, t),
            vy: lerp(entityA.vy, entityB.vy, t)
        };
    }

    return {
        tick: b.tick,
        entities,
        projectiles: lerpProjectiles(a.projectiles, b.projectiles, t)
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

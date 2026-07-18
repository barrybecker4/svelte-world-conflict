import type { BulletState, TankBattleState } from '$lib/game/entities/gameTypes';
import {
    resolveEntityRenderPose,
    resolveProjectileRenderPos,
    type EntityPose,
    type PositionSnapshot
} from 'multiplayer-framework/client';

export type { PositionSnapshot, RenderPositionsRef, TimedPositionSnapshot } from 'multiplayer-framework/client';

export {
    advanceRenderSnapshots,
    createRenderPositionsRef,
    lerpPositionSnapshot,
    resolveEntityRenderPose as resolveTankRenderPose,
    resolveLerpStartSnapshot,
    resolveProjectileRenderPos as resolveBulletRenderPos,
    sampleRenderSnapshot
} from 'multiplayer-framework/client';

/** Extract render positions from an authoritative game state. */
export function stateToPositionSnapshot(state: TankBattleState): PositionSnapshot {
    const entities: Record<number, EntityPose> = {};
    for (const [slotStr, tank] of Object.entries(state.tanks)) {
        entities[Number(slotStr)] = {
            x: tank.x,
            y: tank.y,
            angle: tank.angle,
            vx: tank.vx,
            vy: tank.vy
        };
    }
    return {
        tick: state.tick,
        entities,
        projectiles: state.bullets.map(b => ({ id: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy }))
    };
}

/** Overlay interpolated positions onto authoritative state for rendering only. */
export function mergeRenderState(eventState: TankBattleState, position: PositionSnapshot): TankBattleState {
    const tanks = { ...eventState.tanks };
    for (const [slotStr, tank] of Object.entries(eventState.tanks)) {
        const slot = Number(slotStr);
        tanks[slot] = { ...tank, ...resolveEntityRenderPose(tank, slot, position) };
    }

    const bullets = eventState.bullets.map((bullet: BulletState) => ({
        ...bullet,
        ...resolveProjectileRenderPos(bullet, position)
    }));

    return { ...eventState, tanks, bullets };
}

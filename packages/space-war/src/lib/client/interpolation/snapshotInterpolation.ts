import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';
import type { EntityPose, PositionSnapshot } from 'multiplayer-framework/client';

export type { PositionSnapshot, RenderPositionsRef, TimedPositionSnapshot } from 'multiplayer-framework/client';

export {
    advanceRenderSnapshots,
    createRenderPositionsRef,
    lerpPositionSnapshot,
    resolveEntityRenderPose as resolveShipRenderPose,
    resolveLerpStartSnapshot,
    resolveProjectileRenderPos as resolvePhotonRenderPos,
    sampleRenderSnapshot
} from 'multiplayer-framework/client';

/** Extract render positions from an authoritative game state. */
export function stateToPositionSnapshot(state: SpaceWarState): PositionSnapshot {
    const entities: Record<number, EntityPose> = {};
    for (const [slotStr, ship] of Object.entries(state.ships)) {
        entities[Number(slotStr)] = {
            x: ship.x,
            y: ship.y,
            angle: ship.angle,
            vx: ship.vx,
            vy: ship.vy
        };
    }
    return {
        tick: state.tick,
        entities,
        projectiles: state.photons.map(p => ({ id: p.id, x: p.x, y: p.y, vx: p.vx, vy: p.vy }))
    };
}

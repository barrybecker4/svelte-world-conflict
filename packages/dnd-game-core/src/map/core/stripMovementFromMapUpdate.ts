import type { MapUpdate } from '../../bookkeeping/schema';

/** Remove travel/discovery fields; keep presence, doors, entities, landmarks. */
export function stripMovementFromMapUpdate(
    mapUpdate: MapUpdate | undefined
): MapUpdate | undefined {
    if (!mapUpdate) return undefined;
    return {
        ...mapUpdate,
        move: undefined,
        reveal: undefined,
        levelTransition: undefined,
        discover: undefined
    };
}

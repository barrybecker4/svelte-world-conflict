import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';

/** Strip wire-only ephemeral fields and ensure mortgagedProperties is JSON-serializable. */
export function stateForPersistence(state: GalactopolyGameStateData): GalactopolyGameStateData {
    const mortgagedProperties =
        state.mortgagedProperties instanceof Set
            ? Array.from(state.mortgagedProperties)
            : Array.isArray(state.mortgagedProperties)
              ? [...state.mortgagedProperties]
              : [];

    return {
        ...state,
        recentMovementReplays: [],
        mortgagedProperties: mortgagedProperties as unknown as Set<number>
    };
}

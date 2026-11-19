import { describe, expect, it } from 'vitest';
import type { StructureState } from '#lib/game/entities/gameTypes.js';
import { structureOverlayMode } from '#lib/renderer/fx/entityOverlays.js';

function structure(
    partial: Partial<StructureState> & Pick<StructureState, 'type'>
): StructureState {
    return {
        id: 's_test',
        owner: 0,
        x: 0,
        y: 0,
        hp: 100,
        buildProgress: 1,
        buildQueue: [],
        production: null,
        autoBuild: [],
        rallyX: null,
        rallyY: null,
        mineId: null,
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0,
        holdFire: false,
        heading: 0,
        blockedCells: [],
        shieldPool: 0,
        shieldQuietTicks: 0,
        ...partial
    };
}

describe('structureOverlayMode', () => {
    it('prefers construction while incomplete', () => {
        expect(
            structureOverlayMode(
                structure({
                    type: 'factory',
                    buildProgress: 0.4,
                    production: { unitType: 'tank', progress: 0.5 }
                })
            )
        ).toBe('construction');
    });

    it('shows production when factory is complete and working', () => {
        expect(
            structureOverlayMode(
                structure({
                    type: 'factory',
                    buildProgress: 1,
                    production: { unitType: 'tank', progress: 0.5 }
                })
            )
        ).toBe('production');
    });

    it('shows shield chrome for a complete shield generator', () => {
        expect(
            structureOverlayMode(
                structure({ type: 'shieldGenerator', buildProgress: 1, shieldPool: 100 })
            )
        ).toBe('shield');
    });

    it('returns none for ordinary complete structures', () => {
        expect(structureOverlayMode(structure({ type: 'powerPlant', buildProgress: 1 }))).toBe('none');
    });
});

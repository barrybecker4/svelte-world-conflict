import { describe, expect, it } from 'vitest';
import { GalacticGameStateFactory } from '#lib/game/state/GalacticGameStateFactory.js';
import type { PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';

describe('GalacticGameState.toJSON', () => {
    it('preserves lastUpdateTime instead of stamping Date.now()', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', name: 'A' },
            { slotIndex: 1, type: 'Set', name: 'B' }
        ];
        const gs = GalacticGameStateFactory.createInitialState(
            'tojson-time',
            slots,
            {
                neutralPlanetCount: 0,
                armadaSpeed: 100,
                gameDuration: 30,
                stateBroadcastInterval: 1000,
                neutralShipsMin: 1,
                neutralShipsMultiplierMax: 1,
                productionRate: GALACTIC_CONSTANTS.DEFAULT_PRODUCTION_RATE
            },
            'tojson-seed'
        );
        const frozen = 1_700_000_000_000;
        gs.state.lastUpdateTime = frozen;

        const before = Date.now();
        const json = gs.toJSON();
        const after = Date.now();

        expect(json.lastUpdateTime).toBe(frozen);
        // Guard against regressions that reintroduce Date.now() stamping.
        expect(json.lastUpdateTime).not.toBeGreaterThanOrEqual(before);
        expect(after).toBeGreaterThanOrEqual(before);
    });
});

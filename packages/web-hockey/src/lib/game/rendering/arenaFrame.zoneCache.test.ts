import { describe, expect, it } from 'vitest';
import { buildTable } from '#lib/game/table/buildTable.js';
import {
    clearMalletZoneLineCache,
    getMalletZoneLinesForRender,
    zoneLinesCacheKey
} from './arenaFrame';

describe('mallet zone line render cache', () => {
    it('uses distinct keys for different table sizes with the same sealed mask', () => {
        expect(zoneLinesCacheKey(4, 0)).not.toBe(zoneLinesCacheKey(5, 0));
        expect(zoneLinesCacheKey(5, 0)).not.toBe(zoneLinesCacheKey(5, 1 << 2));
    });

    it('does not reuse 5-player zone lines for a later 4-player table', () => {
        clearMalletZoneLineCache();

        const five = getMalletZoneLinesForRender(buildTable(5));
        expect(five.length).toBe(5);

        const four = getMalletZoneLinesForRender(buildTable(4));
        expect(four.length).toBe(4);
        expect(four).not.toBe(five);
    });
});

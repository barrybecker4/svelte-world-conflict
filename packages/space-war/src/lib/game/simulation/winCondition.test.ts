import { describe, expect, it } from 'vitest';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { pickWinnerId } from './winCondition';

function player(slotIndex: number, kills: number, deaths: number): Player {
    return { slotIndex, name: `P${slotIndex}`, color: '#fff', isAI: false, kills, deaths };
}

describe('pickWinnerId', () => {
    it('picks the player with the most kills', () => {
        expect(pickWinnerId([player(0, 1, 0), player(1, 3, 5), player(2, 2, 0)])).toBe(1);
    });

    it('breaks a kills tie by fewer deaths', () => {
        expect(pickWinnerId([player(0, 3, 2), player(1, 3, 1)])).toBe(1);
    });

    it('is a draw when kills and deaths tie for first', () => {
        expect(pickWinnerId([player(0, 2, 1), player(1, 2, 1), player(2, 0, 0)])).toBeUndefined();
    });

    it('ignores ties below first place', () => {
        expect(pickWinnerId([player(0, 1, 1), player(1, 1, 1), player(2, 4, 0)])).toBe(2);
    });

    it('is a draw with no players', () => {
        expect(pickWinnerId([])).toBeUndefined();
    });
});

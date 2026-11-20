import { describe, it, expect } from 'vitest';
import { withCommittedTurnStats } from './animationFrameState';
import type { GameStateData } from '#lib/game/entities/gameTypes.js';

function state(overrides: Partial<GameStateData>): GameStateData {
    return {
        turnNumber: 2,
        currentPlayerSlot: 0,
        movesRemaining: 3,
        faithByPlayer: { 0: 10, 1: 5 },
        soldiersByRegion: {},
        ownersByRegion: {},
        ...overrides
    } as GameStateData;
}

describe('withCommittedTurnStats', () => {
    it('keeps committed moves and faith for a frame in the same turn', () => {
        const committed = state({ movesRemaining: 2, faithByPlayer: { 0: 7, 1: 5 } });
        const frame = state({ movesRemaining: 3, soldiersByRegion: { 4: [] } });

        const result = withCommittedTurnStats(frame, committed);

        expect(result.movesRemaining).toBe(2);
        expect(result.faithByPlayer).toEqual({ 0: 7, 1: 5 });
        expect(result.soldiersByRegion).toBe(frame.soldiersByRegion);
    });

    it('passes the frame through when the turn differs', () => {
        const committed = state({ movesRemaining: 0 });
        const frame = state({ turnNumber: 3, currentPlayerSlot: 1, movesRemaining: 3 });

        expect(withCommittedTurnStats(frame, committed)).toBe(frame);
    });

    it('passes the frame through when nothing is committed yet', () => {
        const frame = state({});
        expect(withCommittedTurnStats(frame, null)).toBe(frame);
    });
});

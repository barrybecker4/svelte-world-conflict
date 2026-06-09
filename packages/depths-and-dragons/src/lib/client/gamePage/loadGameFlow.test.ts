import { describe, expect, it, vi } from 'vitest';
import { fetchFullGameIfNeeded, needsFullGameFetch, resolveLoadGameAction } from './loadGameFlow';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';

describe('resolveLoadGameAction', () => {
    it('returns pending for lobby games', () => {
        const game = createNewGameRecord('dnd-lobby', 'Host', 2, PLAYER_COLORS);
        const action = resolveLoadGameAction({
            game,
            uiPhase: 'loading',
            silent: false,
            savedSlot: 0,
            hostSlotIndex: 0,
            savedClaimId: null,
            slotForFetch: undefined
        });
        expect(action.type).toBe('pending');
    });
});

describe('needsFullGameFetch', () => {
    it('returns false when slot fetch is undefined', () => {
        const game = createNewGameRecord('dnd-1', 'Host', 2, PLAYER_COLORS);
        expect(
            needsFullGameFetch(game, undefined, {
                type: 'rejoin',
                fullGame: game
            })
        ).toBe(false);
    });

    it('returns true for rejoin when slot fetch is set', () => {
        const game = createNewGameRecord('dnd-1', 'Host', 2, PLAYER_COLORS);
        game.status = 'ACTIVE';
        expect(
            needsFullGameFetch(game, 0, {
                type: 'rejoin',
                fullGame: game
            })
        ).toBe(true);
    });
});

describe('fetchFullGameIfNeeded', () => {
    it('fetches full game when slot-filtered fetch was used', async () => {
        const partial = createNewGameRecord('dnd-1', 'Host', 2, PLAYER_COLORS);
        partial.status = 'ACTIVE';
        const full = { ...partial, lastUpdateAt: 999 };
        const getGameState = vi.fn().mockResolvedValue(full);
        const result = await fetchFullGameIfNeeded('dnd-1', 0, { type: 'rejoin', fullGame: partial }, partial, {
            getGameState
        });
        expect(getGameState).toHaveBeenCalledWith('dnd-1');
        expect(result.lastUpdateAt).toBe(999);
    });

    it('returns partial game when full fetch is not needed', async () => {
        const game = createNewGameRecord('dnd-1', 'Host', 2, PLAYER_COLORS);
        const getGameState = vi.fn();
        const result = await fetchFullGameIfNeeded('dnd-1', undefined, { type: 'pending', savedSlot: 0 }, game, {
            getGameState
        });
        expect(getGameState).not.toHaveBeenCalled();
        expect(result).toBe(game);
    });
});

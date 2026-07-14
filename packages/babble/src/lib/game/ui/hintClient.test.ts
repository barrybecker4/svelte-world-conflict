import { describe, expect, it } from 'vitest';
import { createNewGameRecord } from '../lobby/initialState';
import { activateGameFromLobby } from '../lobby/startFromLobby';
import type { HintPlay } from '../hints/types';
import { hintsForTurn, retainSelectedHint } from './hintClient';

function makeActiveGame(hintsEnabled: boolean) {
    const game = createNewGameRecord('hint-game', 'Host', {
        maxPlayers: 1,
        playMode: 'turn',
        hintsEnabled,
        turnSeconds: null
    });
    activateGameFromLobby(game, Date.now());
    return game;
}

describe('hintsForTurn', () => {
    it('returns empty when hints disabled', () => {
        const game = makeActiveGame(false);
        expect(hintsForTurn(game, 0)).toEqual([]);
    });

    it('returns empty when slot is null', () => {
        const game = makeActiveGame(true);
        expect(hintsForTurn(game, null)).toEqual([]);
    });

    it('returns empty when game is null', () => {
        expect(hintsForTurn(null, 0)).toEqual([]);
    });

    it('returns top plays when active with hints on', () => {
        const game = makeActiveGame(true);
        const rack = game.babble.racks['0'] ?? [];
        // Ensure at least some letters for first move
        expect(rack.length).toBe(7);
        const hints = hintsForTurn(game, 0);
        expect(Array.isArray(hints)).toBe(true);
        expect(hints.length).toBeLessThanOrEqual(5);
    });
});

describe('retainSelectedHint', () => {
    const hint: HintPlay = {
        word: 'AT',
        score: 2,
        placements: [
            { row: 7, col: 7, tileId: 't1' },
            { row: 7, col: 8, tileId: 't2' }
        ]
    };

    it('keeps selection when rack still has those tiles', () => {
        expect(
            retainSelectedHint(hint, [
                { id: 't1', letter: 'A' },
                { id: 't2', letter: 'T' }
            ])
        ).toBe(hint);
    });

    it('clears selection when a tile is missing', () => {
        expect(retainSelectedHint(hint, [{ id: 't1', letter: 'A' }])).toBeNull();
    });

    it('returns null when nothing selected', () => {
        expect(retainSelectedHint(null, [{ id: 't1', letter: 'A' }])).toBeNull();
    });
});

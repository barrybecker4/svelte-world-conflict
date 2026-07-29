import { describe, expect, it } from 'vitest';
import { applyLoadGameResult } from './applyLoadGameResult';
import type { PendingGameData, WarfrontState } from '$lib/game/entities/gameTypes';

const state = { gameId: 'wf_1', phase: 'playing' } as WarfrontState;
const pending = {
    status: 'PENDING',
    gameId: 'wf_1',
    players: []
} as PendingGameData;

describe('applyLoadGameResult', () => {
    it('maps error', () => {
        expect(applyLoadGameResult({ kind: 'error', error: 'boom' })).toEqual({
            gameState: null,
            pendingGame: null,
            error: 'boom'
        });
    });

    it('maps pending', () => {
        expect(applyLoadGameResult({ kind: 'pending', pending })).toEqual({
            gameState: null,
            pendingGame: pending,
            error: null
        });
    });

    it('maps ready', () => {
        expect(applyLoadGameResult({ kind: 'ready', gameState: state })).toEqual({
            gameState: state,
            pendingGame: null,
            error: null
        });
    });
});

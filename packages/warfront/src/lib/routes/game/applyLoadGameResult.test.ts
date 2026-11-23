import { describe, expect, it } from 'vitest';
import { applyLoadGameResult } from './applyLoadGameResult';
import type { PendingGameData, WarfrontState } from '#lib/game/entities/gameTypes.js';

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
            playMode: 'room',
            rematchGameId: undefined,
            error: 'boom'
        });
    });

    it('maps pending', () => {
        expect(applyLoadGameResult({ kind: 'pending', pending })).toEqual({
            gameState: null,
            pendingGame: pending,
            playMode: 'room',
            rematchGameId: undefined,
            error: null
        });
    });

    it('maps ready', () => {
        expect(applyLoadGameResult({ kind: 'ready', gameState: state, playMode: 'local' })).toEqual({
            gameState: state,
            pendingGame: null,
            playMode: 'local',
            rematchGameId: undefined,
            error: null
        });
    });

    it('preserves rematchGameId on ready', () => {
        expect(
            applyLoadGameResult({
                kind: 'ready',
                gameState: state,
                playMode: 'room',
                rematchGameId: 'wf_rematch'
            })
        ).toEqual({
            gameState: state,
            pendingGame: null,
            playMode: 'room',
            rematchGameId: 'wf_rematch',
            error: null
        });
    });
});

import { describe, expect, it } from 'vitest';
import { parseGetGameResponse } from './loadGamePage';
import { applyLoadGameResult } from './applyLoadGameResult';
import type { SnakeState } from '#lib/game/entities/gameTypes.js';

describe('parseGetGameResponse', () => {
    it('parses PENDING', () => {
        const result = parseGetGameResponse('sn_1', {
            status: 'PENDING',
            gameId: 'sn_1',
            roomCode: 'ABCD',
            players: [{ slotIndex: 0, name: 'Host' }],
            createdAt: 1
        });
        expect(result).toEqual({
            kind: 'pending',
            pending: {
                status: 'PENDING',
                gameId: 'sn_1',
                roomCode: 'ABCD',
                players: [{ slotIndex: 0, name: 'Host' }],
                pendingConfiguration: undefined,
                createdAt: 1
            }
        });
    });

    it('parses ACTIVE with playMode', () => {
        const gameState = { phase: 'playing' } as SnakeState;
        expect(
            parseGetGameResponse('sn_1', {
                status: 'ACTIVE',
                gameId: 'sn_1',
                gameState,
                playMode: 'local'
            })
        ).toEqual({ kind: 'ready', gameState, playMode: 'local' });
    });

    it('errors when ACTIVE state is missing', () => {
        expect(
            parseGetGameResponse('sn_1', { status: 'ACTIVE', gameId: 'sn_1' })
        ).toEqual({ kind: 'error', error: 'Game active but state is missing' });
    });
});

describe('applyLoadGameResult', () => {
    it('maps pending and ready results', () => {
        expect(
            applyLoadGameResult({
                kind: 'pending',
                pending: {
                    status: 'PENDING',
                    gameId: 'sn_1',
                    players: []
                }
            })
        ).toMatchObject({ pendingGame: { gameId: 'sn_1' }, gameState: null, error: null });

        const gameState = { phase: 'playing' } as SnakeState;
        expect(applyLoadGameResult({ kind: 'ready', gameState, playMode: 'room' })).toEqual({
            gameState,
            pendingGame: null,
            playMode: 'room',
            error: null
        });
    });
});

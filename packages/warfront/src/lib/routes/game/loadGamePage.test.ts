import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GetGameResponse } from '#lib/client/net/GameApiClient.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';

const getGame = vi.fn();

vi.mock('#lib/client/net/GameApiClient.js', () => ({
    GameApiClient: {
        getGame: (...args: unknown[]) => getGame(...args)
    }
}));

import { loadGamePage, parseGetGameResponse } from './loadGamePage';

const minimalState = { gameId: 'wf_1', phase: 'playing' } as WarfrontState;

describe('parseGetGameResponse', () => {
    it('parses PENDING', () => {
        const data = {
            status: 'PENDING',
            gameId: 'wf_1',
            players: [{ slotIndex: 0, name: 'Host' }]
        } as GetGameResponse;
        expect(parseGetGameResponse('wf_1', data)).toEqual({
            kind: 'pending',
            pending: {
                status: 'PENDING',
                gameId: 'wf_1',
                players: [{ slotIndex: 0, name: 'Host' }],
                pendingConfiguration: undefined,
                createdAt: undefined,
                rematchArrivedSlots: undefined
            }
        });
    });

    it('preserves rematchArrivedSlots on PENDING rematch lobbies', () => {
        const data = {
            status: 'PENDING',
            gameId: 'wf_rematch',
            players: [{ slotIndex: 0, name: 'Host' }],
            rematchArrivedSlots: []
        } as GetGameResponse;
        expect(parseGetGameResponse('wf_rematch', data)).toEqual({
            kind: 'pending',
            pending: {
                status: 'PENDING',
                gameId: 'wf_rematch',
                players: [{ slotIndex: 0, name: 'Host' }],
                pendingConfiguration: undefined,
                createdAt: undefined,
                rematchArrivedSlots: []
            }
        });
    });

    it('parses ACTIVE with state as ready', () => {
        const data: GetGameResponse = { status: 'ACTIVE', gameState: minimalState, playMode: 'local' };
        expect(parseGetGameResponse('wf_1', data)).toEqual({
            kind: 'ready',
            gameState: minimalState,
            playMode: 'local',
            rematchGameId: undefined
        });
    });

    it('parses COMPLETED with state as ready', () => {
        const data: GetGameResponse = { status: 'COMPLETED', gameState: minimalState };
        expect(parseGetGameResponse('wf_1', data)).toEqual({
            kind: 'ready',
            gameState: minimalState,
            playMode: 'room',
            rematchGameId: undefined
        });
    });

    it('preserves rematchGameId on COMPLETED', () => {
        const data: GetGameResponse = {
            status: 'COMPLETED',
            gameState: minimalState,
            rematchGameId: 'wf_rematch'
        };
        expect(parseGetGameResponse('wf_1', data)).toEqual({
            kind: 'ready',
            gameState: minimalState,
            playMode: 'room',
            rematchGameId: 'wf_rematch'
        });
    });

    it('errors when ACTIVE lacks gameState', () => {
        expect(parseGetGameResponse('wf_1', { status: 'ACTIVE' })).toEqual({
            kind: 'error',
            error: 'Game active but state is missing'
        });
    });

    it('errors on unknown status', () => {
        expect(parseGetGameResponse('wf_1', { status: 'WEIRD' })).toEqual({
            kind: 'error',
            error: 'Unknown game status: WEIRD'
        });
    });

    it('surfaces API error field', () => {
        expect(parseGetGameResponse('wf_1', { error: 'Game not found' })).toEqual({
            kind: 'error',
            error: 'Game not found'
        });
    });
});

describe('loadGamePage', () => {
    beforeEach(() => {
        getGame.mockReset();
    });

    it('requires gameId', async () => {
        expect(await loadGamePage('')).toEqual({ kind: 'error', error: 'Game ID required' });
    });

    it('returns pending from API', async () => {
        getGame.mockResolvedValue({
            status: 'PENDING',
            gameId: 'wf_1',
            players: []
        });
        const result = await loadGamePage('wf_1');
        expect(result.kind).toBe('pending');
    });

    it('maps fetch failures to error', async () => {
        getGame.mockRejectedValue(new Error('Game not found'));
        expect(await loadGamePage('wf_1')).toEqual({
            kind: 'error',
            error: 'Game not found'
        });
    });
});

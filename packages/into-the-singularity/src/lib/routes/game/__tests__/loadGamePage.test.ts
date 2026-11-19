import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    fetch: vi.fn(),
    get: vi.fn(),
    getCurrentGameId: vi.fn(),
    initializeGameState: vi.fn(),
    loadGameCreator: vi.fn(),
    logger: { warn: vi.fn() }
}));

vi.mock('svelte/store', () => ({
    get: mocks.get
}));

vi.mock('#lib/stores/gameState.js', () => ({
    gameState: {},
    getCurrentGameId: mocks.getCurrentGameId,
    initializeGameState: mocks.initializeGameState
}));

vi.mock('#lib/client/stores/clientStorage.js', () => ({
    loadGameCreator: mocks.loadGameCreator
}));

vi.mock('multiplayer-framework/shared', () => ({
    logger: mocks.logger
}));

import { loadGamePage, parseGameResponse, normalizeStatus } from '../loadGamePage';

describe('normalizeStatus', () => {
    it('uppercases status', () => {
        expect(normalizeStatus('pending')).toBe('PENDING');
        expect(normalizeStatus('ACTIVE')).toBe('ACTIVE');
    });

    it('handles empty and nullish', () => {
        expect(normalizeStatus('')).toBe('');
        expect(normalizeStatus(undefined as never)).toBe('');
    });
});

describe('parseGameResponse', () => {
    it('returns null for empty raw', () => {
        const raw = {};
        const result = parseGameResponse(raw);
        expect(result).toBeNull();
    });

    it('parses full shape', () => {
        const raw = {
            status: 'PENDING',
            gameId: 'its-1',
            players: [{ playerId: 'p1', name: 'Alice' }],
            pendingConfiguration: { maxPlayers: 4 }
        };
        const result = parseGameResponse(raw as Record<string, unknown>);
        expect(result).not.toBeNull();
        expect(result?.status).toBe('PENDING');
        expect(result?.gameId).toBe('its-1');
        expect(result?.players).toHaveLength(1);
        expect(result?.players[0]).toEqual({ playerId: 'p1', name: 'Alice' });
        expect(result?.pendingConfiguration).toEqual({ maxPlayers: 4 });
    });

    it('uses empty array when players is not array', () => {
        const raw = { status: 'PENDING', players: null };
        const result = parseGameResponse(raw as Record<string, unknown>);
        expect(result?.players).toEqual([]);
    });
});

describe('loadGamePage', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', mocks.fetch);
        mocks.fetch.mockReset();
        mocks.get.mockReset();
        mocks.getCurrentGameId.mockReset();
        mocks.initializeGameState.mockReset();
        mocks.loadGameCreator.mockReset();
        mocks.logger.warn.mockReset();
    });

    it('returns error for invalid game id', async () => {
        const result = await loadGamePage('invalid');
        expect(result.error).toContain('Invalid game ID');
        expect(result.gameData).toBeNull();
        expect(mocks.fetch).not.toHaveBeenCalled();
    });

    it('returns error for empty game id', async () => {
        const result = await loadGamePage('');
        expect(result.error).toContain('Invalid game ID');
        expect(result.gameData).toBeNull();
    });

    it('returns error when game fetch is not ok', async () => {
        mocks.fetch.mockResolvedValueOnce({
            ok: false,
            json: async () => ({ error: 'Game not found' })
        });
        const result = await loadGamePage('its-1');
        expect(result.error).toBe('Game not found');
        expect(result.gameData).toBeNull();
    });

    it('returns error when game fetch body has no error key', async () => {
        mocks.fetch.mockResolvedValueOnce({
            ok: false,
            json: async () => ({})
        });
        const result = await loadGamePage('its-1');
        expect(result.error).toBe('Failed to load game');
        expect(result.gameData).toBeNull();
    });

    it('returns gameData for PENDING without state fetch', async () => {
        mocks.fetch.mockResolvedValueOnce({
            ok: true,
            json: async () => ({ status: 'PENDING', gameId: 'its-1', players: [] })
        });
        const result = await loadGamePage('its-1');
        expect(result.error).toBeNull();
        expect(result.gameData).not.toBeNull();
        expect(result.gameData?.status).toBe('PENDING');
        expect(mocks.fetch).toHaveBeenCalledTimes(1);
    });

    it('fetches state and initializes for ACTIVE when state load succeeds', async () => {
        const gamePayload = { status: 'ACTIVE', gameId: 'its-1', players: [] };
        const statePayload = { gameState: { currentDate: 0 } };
        mocks.fetch
            .mockResolvedValueOnce({ ok: true, json: async () => gamePayload })
            .mockResolvedValueOnce({ ok: true, json: async () => statePayload });
        mocks.getCurrentGameId.mockReturnValue(null);
        mocks.get.mockReturnValue(null);
        mocks.loadGameCreator.mockReturnValue({ playerId: 'p1' });

        const result = await loadGamePage('its-1');

        expect(result.error).toBeNull();
        expect(result.gameData?.status).toBe('ACTIVE');
        expect(mocks.fetch).toHaveBeenCalledTimes(2);
        expect(mocks.initializeGameState).toHaveBeenCalledWith(statePayload.gameState, 'p1', 'its-1');
    });

    it('initializes with null player id when spectate option is true', async () => {
        const gamePayload = { status: 'COMPLETED', gameId: 'its-1', players: [] };
        const statePayload = { gameState: { currentDate: 0 } };
        mocks.fetch
            .mockResolvedValueOnce({ ok: true, json: async () => gamePayload })
            .mockResolvedValueOnce({ ok: true, json: async () => statePayload });
        mocks.getCurrentGameId.mockReturnValue(null);
        mocks.get.mockReturnValue(null);
        mocks.loadGameCreator.mockReturnValue({ playerId: 'p1' });

        const result = await loadGamePage('its-1', { spectate: true });

        expect(result.error).toBeNull();
        expect(mocks.initializeGameState).toHaveBeenCalledWith(statePayload.gameState, null, 'its-1');
    });

    it('returns error when state fetch fails for ACTIVE', async () => {
        mocks.fetch
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ status: 'ACTIVE', gameId: 'its-1', players: [] })
            })
            .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) });
        mocks.getCurrentGameId.mockReturnValue(null);
        mocks.get.mockReturnValue(null);

        const result = await loadGamePage('its-1');

        expect(result.error).toBe('Failed to load game state (HTTP 500)');
        expect(result.gameData).toBeNull();
    });

    it('returns API error body when state fetch is not ok and body has error', async () => {
        mocks.fetch
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ status: 'ACTIVE', gameId: 'its-1', players: [] })
            })
            .mockResolvedValueOnce({
                ok: false,
                status: 403,
                json: async () => ({ error: 'State forbidden' })
            });
        mocks.getCurrentGameId.mockReturnValue(null);
        mocks.get.mockReturnValue(null);

        const result = await loadGamePage('its-1');

        expect(result.error).toBe('State forbidden');
        expect(result.gameData).toBeNull();
    });

    it('does not fetch state when game state is already loaded for this game', async () => {
        mocks.fetch.mockResolvedValueOnce({
            ok: true,
            json: async () => ({ status: 'ACTIVE', gameId: 'its-1', players: [] })
        });
        mocks.getCurrentGameId.mockReturnValue('its-1');
        mocks.get.mockReturnValue({ currentDate: 1 });

        const result = await loadGamePage('its-1');

        expect(result.error).toBeNull();
        expect(mocks.fetch).toHaveBeenCalledTimes(1);
        expect(mocks.initializeGameState).not.toHaveBeenCalled();
    });

    it('returns error when state response is ok but gameState is missing', async () => {
        mocks.fetch
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ status: 'ACTIVE', gameId: 'its-1', players: [] })
            })
            .mockResolvedValueOnce({ ok: true, json: async () => ({}) });
        mocks.getCurrentGameId.mockReturnValue(null);
        mocks.get.mockReturnValue(null);

        const result = await loadGamePage('its-1');

        expect(result.error).toBe('Failed to load game state');
        expect(result.gameData).toBeNull();
        expect(mocks.initializeGameState).not.toHaveBeenCalled();
    });

    it('returns error for unknown status', async () => {
        mocks.fetch.mockResolvedValueOnce({
            ok: true,
            json: async () => ({ status: 'UNKNOWN', gameId: 'its-1', players: [] })
        });
        const result = await loadGamePage('its-1');
        expect(result.error).toContain('Unknown game status');
        expect(result.gameData).toBeNull();
        expect(mocks.logger.warn).toHaveBeenCalled();
    });

    it('returns error when fetch throws', async () => {
        mocks.fetch.mockRejectedValue(new Error('Network error'));
        const result = await loadGamePage('its-1');
        expect(result.error).toBe('Network error');
        expect(result.gameData).toBeNull();
    });
});

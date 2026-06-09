import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameApiClient } from './GameApiClient';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';

const mockGame = createNewGameRecord('dnd-1', 'Host', 2, PLAYER_COLORS);

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' }
    });
}

describe('GameApiClient', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('propagates server error message from createGame', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(jsonResponse({ error: 'Host not verified' }, 403))
        );
        await expect(GameApiClient.createGame({ playerName: 'A', playerSetup: {} as never })).rejects.toThrow(
            'Host not verified'
        );
    });

    it('unwraps game from getGameState response', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ game: mockGame })));
        const game = await GameApiClient.getGameState('dnd-1');
        expect(game.gameId).toBe('dnd-1');
    });

    it('throws when getGameState response omits game', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));
        await expect(GameApiClient.getGameState('dnd-1')).rejects.toThrow('Failed to load game');
    });

    it('throws when listOpenGames fails', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'Server error' }, 500)));
        await expect(GameApiClient.listOpenGames()).rejects.toThrow('Server error');
    });

    it('returns games from listOpenGames on success', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(jsonResponse({ games: [{ gameId: 'dnd-1' }] }))
        );
        const result = await GameApiClient.listOpenGames();
        expect(result.games).toHaveLength(1);
    });

    it('retries claimPlayerSlot on 409 retryable then succeeds', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ error: 'Busy', retryable: true }, 409))
            .mockResolvedValueOnce(
                jsonResponse({ game: mockGame, playerSlotIndex: 0, claimId: 'claim-1' })
            );
        vi.stubGlobal('fetch', fetchMock);
        const result = await GameApiClient.claimPlayerSlot('dnd-1', 0, 'claim-1');
        expect(result.claimId).toBe('claim-1');
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('throws claimPlayerSlot error after non-retryable 409', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(jsonResponse({ error: 'Slot taken', retryable: false }, 409))
        );
        await expect(GameApiClient.claimPlayerSlot('dnd-1', 0, 'claim-1')).rejects.toThrow('Slot taken');
    });

    it('propagates resumeGame error message', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(jsonResponse({ error: 'Not paused' }, 400))
        );
        await expect(GameApiClient.resumeGame('dnd-1')).rejects.toThrow('Not paused');
    });
});

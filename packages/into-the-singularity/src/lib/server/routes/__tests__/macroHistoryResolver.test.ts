import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveMacroHistoryData } from '../macroHistoryResolver';

const mocks = vi.hoisted(() => ({
    getGame: vi.fn(),
    serializeGameState: vi.fn(),
    getHumanPlayerIds: vi.fn()
}));

vi.mock('#lib/server/storage/GameStorage.js', () => ({
    GameStorage: {
        create: () => ({
            getGame: mocks.getGame
        })
    }
}));

vi.mock('#lib/game/state/gameStateSerializer.js', () => ({
    serializeGameState: mocks.serializeGameState
}));

vi.mock('#lib/server/api-utils.js', () => ({
    getHumanPlayerIds: mocks.getHumanPlayerIds
}));

function makePlatform(): App.Platform {
    return {
        env: {} as App.Platform['env'],
        context: { waitUntil: vi.fn() },
        caches: {} as App.Platform['caches']
    };
}

describe('resolveMacroHistoryData', () => {
    beforeEach(() => {
        mocks.getGame.mockReset();
        mocks.serializeGameState.mockReset();
        mocks.getHumanPlayerIds.mockReset();
        mocks.getHumanPlayerIds.mockReturnValue(new Set());
    });

    it('returns notFound when game is missing in storage', async () => {
        mocks.getGame.mockResolvedValue(null);
        const result = await resolveMacroHistoryData('its-1', makePlatform());
        expect(result).toEqual({ kind: 'notFound' });
    });

    it('returns stateMissing when game has no gameState', async () => {
        mocks.getGame.mockResolvedValue({ gameId: 'its-1', gameState: null });
        const result = await resolveMacroHistoryData('its-1', makePlatform());
        expect(result).toEqual({ kind: 'stateMissing' });
    });

    it('returns ok from storage when state exists', async () => {
        mocks.getGame.mockResolvedValue({ gameId: 'its-1', gameState: { currentDate: '2030-01-01' } });
        mocks.serializeGameState.mockReturnValue({
            macroHistory: [{ date: '2030-01-01', indicators: { gdp: 2 } }],
            currentDate: '2030-01-01'
        });

        const result = await resolveMacroHistoryData('its-1', makePlatform());
        expect(result.kind).toBe('ok');
        if (result.kind === 'ok') {
            expect(result.macroHistory).toHaveLength(1);
        }
        expect(mocks.getGame).toHaveBeenCalledTimes(1);
        expect(mocks.serializeGameState).toHaveBeenCalledTimes(1);
    });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMacroDataFromMemory, resolveMacroHistoryData } from '../macroHistoryResolver';

const mocks = vi.hoisted(() => ({
    getGameState: vi.fn(),
    getGame: vi.fn(),
    serializeGameState: vi.fn(),
    getHumanPlayerIds: vi.fn()
}));

vi.mock('$lib/server/game/loop/GameLoopService', () => ({
    getGameState: mocks.getGameState
}));

vi.mock('$lib/server/storage/GameStorage', () => ({
    GameStorage: {
        create: () => ({
            getGame: mocks.getGame
        })
    }
}));

vi.mock('$lib/game/state/gameStateSerializer', () => ({
    serializeGameState: mocks.serializeGameState
}));

vi.mock('$lib/server/api-utils', () => ({
    getHumanPlayerIds: mocks.getHumanPlayerIds
}));

function makePlatform(): App.Platform {
    return {
        env: {} as App.Platform['env'],
        context: { waitUntil: vi.fn() },
        caches: {} as App.Platform['caches']
    };
}

describe('getMacroDataFromMemory', () => {
    beforeEach(() => {
        mocks.getGameState.mockReset();
    });

    it('returns null when in-memory state has no history', () => {
        mocks.getGameState.mockReturnValue(null);
        expect(getMacroDataFromMemory('its-1')).toBeNull();
    });

    it('returns history when in-memory state has macro data', () => {
        mocks.getGameState.mockReturnValue({
            macroHistory: [{ date: '2030-01-01', indicators: { gdp: 1 } }],
            currentDate: '2030-01-01'
        });
        const result = getMacroDataFromMemory('its-1');
        expect(result?.macroHistory).toHaveLength(1);
    });
});

describe('resolveMacroHistoryData', () => {
    beforeEach(() => {
        mocks.getGameState.mockReset();
        mocks.getGame.mockReset();
        mocks.serializeGameState.mockReset();
        mocks.getHumanPlayerIds.mockReset();
        mocks.getHumanPlayerIds.mockReturnValue(new Set());
    });

    it('returns notFound when game is missing in storage', async () => {
        mocks.getGameState.mockReturnValue(null);
        mocks.getGame.mockResolvedValue(null);
        const result = await resolveMacroHistoryData('its-1', makePlatform());
        expect(result).toEqual({ kind: 'notFound' });
    });

    it('returns stateMissing when game has no gameState', async () => {
        mocks.getGameState.mockReturnValue(null);
        mocks.getGame.mockResolvedValue({ gameId: 'its-1', gameState: null });
        const result = await resolveMacroHistoryData('its-1', makePlatform());
        expect(result).toEqual({ kind: 'stateMissing' });
    });

    it('returns ok from storage when state exists', async () => {
        mocks.getGameState.mockReturnValue(null);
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
    });

    it('does not load from storage when in-memory macro history exists', async () => {
        mocks.getGameState.mockReturnValue({
            macroHistory: [{ date: '2030-01-01', indicators: { gdp: 1 } }],
            currentDate: '2030-01-01'
        });

        const result = await resolveMacroHistoryData('its-1', makePlatform());

        expect(result.kind).toBe('ok');
        expect(mocks.getGame).not.toHaveBeenCalled();
        if (result.kind === 'ok') {
            expect(result.macroHistory).toHaveLength(1);
        }
    });
});

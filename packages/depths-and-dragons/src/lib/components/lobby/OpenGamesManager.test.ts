import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('#lib/client/gameController/GameApiClient.js', () => ({
    GameApiClient: {
        listOpenGames: vi.fn(),
        joinGame: vi.fn()
    }
}));

vi.mock('$app/navigation', () => ({
    goto: vi.fn()
}));

function mockLocalStorage(): Storage {
    const store = new Map<string, string>();
    return {
        get length() {
            return store.size;
        },
        clear: () => store.clear(),
        getItem: (key: string) => store.get(key) ?? null,
        key: (index: number) => [...store.keys()][index] ?? null,
        removeItem: (key: string) => {
            store.delete(key);
        },
        setItem: (key: string, value: string) => {
            store.set(key, value);
        }
    };
}

describe('OpenGamesManager', () => {
    let OpenGamesManager: typeof import('./OpenGamesManager').OpenGamesManager;
    let GameApiClient: typeof import('#lib/client/gameController/GameApiClient.js').GameApiClient;
    let manager: InstanceType<typeof OpenGamesManager>;

    beforeEach(async () => {
        vi.stubGlobal('localStorage', mockLocalStorage());
        vi.resetModules();
        ({ OpenGamesManager } = await import('./OpenGamesManager'));
        ({ GameApiClient } = await import('#lib/client/gameController/GameApiClient.js'));
        manager = new OpenGamesManager();
        vi.mocked(GameApiClient.listOpenGames).mockReset();
        vi.mocked(GameApiClient.joinGame).mockReset();
    });

    afterEach(() => {
        manager.destroy();
        vi.unstubAllGlobals();
    });

    it('sets error when listOpenGames fails', async () => {
        vi.mocked(GameApiClient.listOpenGames).mockRejectedValue(new Error('Server error'));
        await manager.loadOpenGames();
        expect(get(manager.error)).toBe('Server error');
        expect(get(manager.loading)).toBe(false);
    });

    it('requires player name before completeJoin', async () => {
        await manager.completeJoin('dnd-1', { characterName: 'Hero' } as never);
        expect(get(manager.error)).toBe('Enter your name first');
        expect(GameApiClient.joinGame).not.toHaveBeenCalled();
    });

    it('requires character setup before completeJoin', async () => {
        localStorage.setItem('dnd_player_name', 'Player');
        await manager.completeJoin('dnd-1', null);
        expect(get(manager.error)).toBe('Character setup is required');
        expect(GameApiClient.joinGame).not.toHaveBeenCalled();
    });

    it('ignores late loadOpenGames result after destroy', async () => {
        let resolveList: (value: { games: unknown[] }) => void = () => {};
        vi.mocked(GameApiClient.listOpenGames).mockReturnValue(
            new Promise(resolve => {
                resolveList = resolve;
            })
        );
        const loadPromise = manager.loadOpenGames();
        manager.destroy();
        resolveList({
            games: [{ gameId: 'dnd-late', status: 'PENDING', playerCount: 1, maxPlayers: 3, createdAt: 1 }]
        });
        await loadPromise;
        expect(get(manager.games)).toEqual([]);
    });
});

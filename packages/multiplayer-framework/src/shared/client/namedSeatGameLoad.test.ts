import { describe, expect, it, vi } from 'vitest';
import { loadNamedSeatGame } from './namedSeatGameLoad';

describe('loadNamedSeatGame', () => {
    it('resolves pending game to waiting phase', async () => {
        const storage = {
            loadGameCreator: () => null,
            loadPlayerName: () => 'Ada',
            saveGameCreator: vi.fn()
        };

        const result = await loadNamedSeatGame({
            gameId: 'g1',
            storage: storage as never,
            fetchGame: async () => ({
                status: 'PENDING',
                players: [{ slotIndex: 0, name: 'Ada', color: '#fff' }]
            }),
            currentUiPhase: 'loading',
            silent: false
        });

        expect(result).toMatchObject({
            kind: 'loaded',
            uiPhase: 'waiting',
            slotIndex: 0,
            myPlayerName: 'Ada'
        });
    });
});

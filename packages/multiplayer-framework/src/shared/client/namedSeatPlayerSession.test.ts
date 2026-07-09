import { describe, expect, it } from 'vitest';
import { saveNamedSeatPlayerSession, joinNamedSeatGame } from './namedSeatPlayerSession';

describe('namedSeatPlayerSession', () => {
    it('saves slot session via storage', () => {
        const saved: unknown[] = [];
        const storage = {
            saveGameCreator: (_gameId: string, data: unknown) => {
                saved.push(data);
            }
        };

        saveNamedSeatPlayerSession(storage as never, 'game-1', { slotIndex: 2, name: 'Ada' });

        expect(saved).toEqual([
            {
                playerId: '2',
                playerSlotIndex: 2,
                playerName: 'Ada'
            }
        ]);
    });

    it('joins and persists session', async () => {
        const saved: unknown[] = [];
        const storage = {
            saveGameCreator: (_gameId: string, data: unknown) => {
                saved.push(data);
            }
        };

        const result = await joinNamedSeatGame(
            async () => ({ player: { slotIndex: 1, name: 'Bob' }, success: true }),
            storage as never,
            ' game-2 ',
            'Bob'
        );

        expect(result.player.name).toBe('Bob');
        expect(saved).toHaveLength(1);
    });
});

import { describe, expect, it, vi } from 'vitest';
import type { GameRecord } from '@dnd/game-core/types';
import { handleChatMessage } from './handleChat';
import type { SessionGameCache } from './gameCache';
import { TurnDebounce } from './turnDebounce';

function activeGame(): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 1,
        players: [{ slotIndex: 0, name: 'Alice', color: '#f00' }],
        lastUpdateAt: Date.now(),
        dnd: {
            scenarioId: 'test',
            sheets: {
                '0': {
                    id: '0',
                    name: 'Alice',
                    class: 'Fighter',
                    level: 1,
                    hp: { current: 10, max: 10 },
                    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }
                }
            },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now()
    };
}

describe('handleChatMessage', () => {
    it('queues movement actions without throwing when oocIntent is absent', async () => {
        const game = activeGame();
        const gameCache = {
            loadGameForSession: vi.fn(async () => game),
            invalidateGame: vi.fn()
        } as unknown as SessionGameCache;
        const turnDebounce = new TurnDebounce();

        const result = await handleChatMessage(
            {} as import('../env').DndWorkerEnv,
            gameCache,
            turnDebounce,
            {
                gameId: game.gameId,
                playerId: '0',
                text: 'go south',
                kind: 'action',
                movementIntent: { steps: ['s'] }
            },
            game.gameId,
            '0'
        );

        expect(result.kind).toBe('queued');
        if (result.kind === 'queued') {
            expect(result.msg.text).toBe('go south');
            expect(result.msg.movementIntent?.steps?.length).toBeGreaterThan(0);
        }
    });
});

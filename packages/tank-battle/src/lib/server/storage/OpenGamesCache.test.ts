import { describe, expect, it } from 'vitest';
import type { GameRecord } from './types';
import { createPlayer } from '#lib/server/api-utils.js';
import { hasSeatedHuman, shouldKeepInOpenCache } from './OpenGamesCache';

function makePending(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'tb-1',
        status: 'PENDING',
        players: [createPlayer('Host', 0, false)],
        createdAt: Date.now(),
        lastUpdateAt: Date.now(),
        gameType: 'MULTIPLAYER',
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Open' },
                { slotIndex: 2, type: 'Open' }
            ],
            settings: { mapId: 'arena-classic' }
        },
        ...overrides
    };
}

describe('shouldKeepInOpenCache', () => {
    it('keeps a pending lobby with a human and an open seat', () => {
        expect(shouldKeepInOpenCache(makePending())).toBe(true);
    });

    it('drops a pending lobby with no seated humans', () => {
        const abandoned = makePending({
            players: [],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Open' },
                    { slotIndex: 1, type: 'Open' },
                    { slotIndex: 2, type: 'Open' }
                ],
                settings: { mapId: 'arena-classic' }
            }
        });
        expect(hasSeatedHuman(abandoned)).toBe(false);
        expect(shouldKeepInOpenCache(abandoned)).toBe(false);
    });

    it('drops an ACTIVE game even when slots look open', () => {
        expect(shouldKeepInOpenCache(makePending({ status: 'ACTIVE' }))).toBe(false);
    });

    it('drops a full pending lobby with no Open seats', () => {
        const full = makePending({
            players: [createPlayer('Host', 0, false), createPlayer('Guest', 1, false)],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Host' },
                    { slotIndex: 1, type: 'Set', name: 'Guest' }
                ],
                settings: { mapId: 'arena-classic' }
            }
        });
        expect(shouldKeepInOpenCache(full)).toBe(false);
    });
});

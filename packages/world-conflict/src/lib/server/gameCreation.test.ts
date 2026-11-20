import { describe, it, expect } from 'vitest';
import { createGameRecord } from './gameCreation';

function templeCount(record: ReturnType<typeof createGameRecord>): number {
    const regions = (record.worldConflictState as { regions: Array<{ hasTemple: boolean }> }).regions;
    return regions.filter(r => r.hasTemple).length;
}

describe('createGameRecord', () => {
    it('generates a temple for every non-Off seat when no map is supplied', () => {
        for (let i = 0; i < 20; i++) {
            const record = createGameRecord({
                playerName: 'P1',
                gameType: 'MULTIPLAYER',
                playerSlots: [
                    { type: 'Set', name: 'P1', slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Open', slotIndex: 2 },
                    { type: 'AI', slotIndex: 3 }
                ],
                settings: { mapSize: 'Small' }
            });
            expect(templeCount(record)).toBeGreaterThanOrEqual(4);
        }
    });
});

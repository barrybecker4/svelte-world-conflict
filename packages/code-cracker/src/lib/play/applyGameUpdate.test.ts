import { describe, expect, it } from 'vitest';
import type { GameRecord } from '#lib/game/types.js';
import { createInitialCodeCracker } from '#lib/game/logic.js';
import { planGameUpdate } from './applyGameUpdate.js';

function game(partial: Partial<GameRecord> = {}): GameRecord {
    const now = 1_000_000;
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        players: [{ slotIndex: 0, name: 'M', color: '#f00', isAI: false, role: 'master' }],
        codeCracker: createInitialCodeCracker({ positions: 4 }, []),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        hostSlotIndex: 0,
        masterSlotIndex: 0,
        ...partial
    };
}

describe('planGameUpdate', () => {
    it('skips stale snapshots', () => {
        const current = game({ lastUpdateAt: 200 });
        const planned = planGameUpdate({
            current,
            next: game({ lastUpdateAt: 100 }),
            prevLocked: false,
            focusedSlot: null
        });
        expect(planned.skipped).toBe(true);
        expect(planned.game).toBe(current);
    });

    it('flags lock notice and celebrate transitions', () => {
        const locked = planGameUpdate({
            current: game({
                lastUpdateAt: 1,
                codeCracker: { ...game().codeCracker, secretLocked: false }
            }),
            next: game({
                lastUpdateAt: 2,
                codeCracker: { ...game().codeCracker, secretLocked: true }
            }),
            prevLocked: false,
            focusedSlot: null
        });
        expect(locked.skipped).toBe(false);
        expect(locked.showLockNotice).toBe(true);
        expect(locked.prevLocked).toBe(true);

        const celebrate = planGameUpdate({
            current: game({ status: 'ACTIVE', lastUpdateAt: 1 }),
            next: game({
                status: 'COMPLETED',
                lastUpdateAt: 2,
                codeCracker: {
                    ...game().codeCracker,
                    winnerSlotIndex: 1,
                    noWinner: false
                }
            }),
            prevLocked: true,
            focusedSlot: null
        });
        expect(celebrate.celebrate).toBe(true);
        expect(celebrate.phase).toBe('completed');
        expect(celebrate.focusedSlot).toBe(1);
    });

    it('remembers host only while pending', () => {
        const pending = planGameUpdate({
            current: null,
            next: game({ status: 'PENDING', hostSlotIndex: 2, lastUpdateAt: 1 }),
            prevLocked: false,
            focusedSlot: null
        });
        expect(pending.rememberHostSlot).toBe(2);
        expect(pending.phase).toBe('waiting');
    });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';
import { SnakeSyncClient } from '#lib/client/sync/SnakeSyncClient.js';
import { createLocalSnakeSession } from './localSnakeSession';

describe('createLocalSnakeSession', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('advances ticks locally and reports finish', () => {
        vi.useFakeTimers();
        const players = [
            { slotIndex: 0, name: 'P', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'Bot', color: '#0f0', isAI: true, difficulty: 'easy' as const }
        ];
        const state = createInitialState('sn-local', players, {
            boardPreset: 'small',
            totalRounds: 1,
            speed: 10
        });
        // Skip countdown so ticks enter playing immediately.
        state.phase = 'playing';
        state.countdownTicksRemaining = 0;

        const sync = new SnakeSyncClient();
        sync.reset(state);
        const onFinished = vi.fn();
        const session = createLocalSnakeSession({ sync, onFinished, tickMs: 50 });
        session.start();

        // Force human death via resign so match can finish.
        session.submit({ type: 'resign', slotIndex: 0 });

        // Drive enough ticks for AI-only round / interstitial / finish.
        for (let i = 0; i < 500; i++) {
            vi.advanceTimersByTime(50);
            if (onFinished.mock.calls.length > 0) break;
        }

        expect(onFinished).toHaveBeenCalled();
        expect(onFinished.mock.calls[0]![0].phase).toBe('finished');
        session.destroy();
    });

    it('applies turns without a room session', () => {
        const players = [{ slotIndex: 0, name: 'P', color: '#f00', isAI: false }];
        const state = createInitialState('sn-turn', players, { totalRounds: 1 });
        state.phase = 'playing';
        state.countdownTicksRemaining = 0;
        const headingBefore = state.snakes[0]!.heading;

        const sync = new SnakeSyncClient();
        sync.reset(state);
        const session = createLocalSnakeSession({
            sync,
            onFinished: () => undefined,
            tickMs: 50
        });
        session.submit({ type: 'turn', slotIndex: 0, direction: 1 });

        const after = sync.getSnapshot().state!;
        expect(after.snakes[0]!.heading).not.toBe(headingBefore);
        session.destroy();
    });
});

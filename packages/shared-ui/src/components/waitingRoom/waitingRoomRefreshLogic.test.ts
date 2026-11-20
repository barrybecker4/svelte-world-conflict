import { describe, it, expect } from 'vitest';
import { decideRefreshActions } from './waitingRoomRefreshLogic';

describe('waitingRoomRefreshLogic', () => {
    describe('decideRefreshActions', () => {
        it('triggers start when status is non-PENDING and hasStarted is false', () => {
            const decision = decideRefreshActions('ACTIVE', false);
            expect(decision.shouldTriggerStart).toBe(true);
            expect(decision.shouldUpdateGame).toBe(false);
            expect(decision.shouldResetLatch).toBe(false);
        });

        it('triggers start when status is non-PENDING even if hasStarted is true', () => {
            // This can happen after latch reset
            const decision = decideRefreshActions('ACTIVE', true);
            expect(decision.shouldTriggerStart).toBe(true);
            expect(decision.shouldUpdateGame).toBe(false);
            expect(decision.shouldResetLatch).toBe(false);
        });

        it('updates game and does not reset latch when PENDING and hasStarted is false', () => {
            const decision = decideRefreshActions('PENDING', false);
            expect(decision.shouldTriggerStart).toBe(false);
            expect(decision.shouldUpdateGame).toBe(true);
            expect(decision.shouldResetLatch).toBe(false);
        });

        it('resets latch when PENDING but hasStarted is true (eventual consistency race)', () => {
            // This is the key fix: if we already triggered onGameStarted but parent
            // still shows us and we see PENDING again, reset the latch so the next
            // non-PENDING check will re-trigger onGameStarted
            const decision = decideRefreshActions('PENDING', true);
            expect(decision.shouldTriggerStart).toBe(false);
            expect(decision.shouldUpdateGame).toBe(true);
            expect(decision.shouldResetLatch).toBe(true);
        });

        it('handles the full eventual consistency race sequence', () => {
            // Simulate the race: ACTIVE (from WS) → PENDING (stale KV) → ACTIVE (KV caught up)
            let hasStarted = false;

            // First poll: sees ACTIVE from WebSocket or fast KV
            const decision1 = decideRefreshActions('ACTIVE', hasStarted);
            expect(decision1.shouldTriggerStart).toBe(true);
            // Component calls triggerGameStartedOnce which sets hasStarted = true
            hasStarted = true;

            // Parent's loadGame still sees PENDING (stale KV), waiting room stays mounted
            // Next poll: sees PENDING again
            const decision2 = decideRefreshActions('PENDING', hasStarted);
            expect(decision2.shouldTriggerStart).toBe(false);
            expect(decision2.shouldUpdateGame).toBe(true);
            expect(decision2.shouldResetLatch).toBe(true);
            // Apply the reset
            if (decision2.shouldResetLatch) {
                hasStarted = false;
            }

            // Next poll: KV has caught up, sees ACTIVE again
            const decision3 = decideRefreshActions('ACTIVE', hasStarted);
            expect(decision3.shouldTriggerStart).toBe(true);
            // This re-triggers onGameStarted, parent retries, now sees ACTIVE
        });
    });
});

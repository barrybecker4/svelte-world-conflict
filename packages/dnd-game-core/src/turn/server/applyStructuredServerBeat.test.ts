import { describe, expect, it } from 'vitest';
import { ravineGame } from '../../__tests__/helpers/gameFixtures';
import { emptyBeatPlan, emptyBookkeepingDiff } from '../../__tests__/helpers/structuredInputs';
import {
    applyStructuredBeatPlanPhase,
    applyStructuredBookkeepingPhase,
    applyStructuredMovementPhase,
    applyStructuredServerBeat,
    prepareBeatPlanForServer
} from './applyStructuredServerBeat';

describe('applyStructuredServerBeat', () => {
    it('moves east via beat plan through movement + bookkeeping', async () => {
        const game = ravineGame('ravine-stairs');
        const result = await applyStructuredServerBeat({
            game,
            beatPlan: emptyBeatPlan({ movement: { steps: ['e'] } }),
            bookkeepingDiff: emptyBookkeepingDiff()
        });
        expect(result.movement.validatedMovement.status).toBe('accepted');
        if (result.movement.validatedMovement.status === 'accepted') {
            expect(result.movement.validatedMovement.toRoomId).toBe('twisted-grove');
        }
        expect(game.dnd.explorationMap!.positions['0']).toBe('twisted-grove');
    });

    it('applyStructuredMovementPhase respects movementAlreadyApplied', async () => {
        const game = ravineGame('ravine-stairs');
        const beat = applyStructuredBeatPlanPhase({
            game,
            beatPlan: emptyBeatPlan({ movement: { steps: ['e'] } }),
            presentSlots: [0]
        });
        const first = await applyStructuredMovementPhase({
            game,
            beatPlan: beat.beatPlan,
            presentSlots: [0]
        });
        expect(first.movementAlreadyApplied).toBe(true);
        const roomAfterFirst = game.dnd.explorationMap!.positions['0'];

        const second = await applyStructuredMovementPhase({
            game,
            beatPlan: beat.beatPlan,
            presentSlots: [0],
            movementAlreadyApplied: true
        });
        expect(second.movementAlreadyApplied).toBe(true);
        expect(game.dnd.explorationMap!.positions['0']).toBe(roomAfterFirst);
    });

    it('prepareBeatPlanForServer merges client movement intent', () => {
        const game = ravineGame();
        const plan = prepareBeatPlanForServer(
            game,
            emptyBeatPlan(),
            {
                userBatch: [
                    {
                        id: 'm1',
                        t: 0,
                        authorSlot: 0,
                        kind: 'action',
                        text: 'west',
                        threadId: 'main',
                        movementIntent: { steps: ['w'] }
                    }
                ],
                anchorSlot: 0,
                presentSlots: [0]
            }
        );
        expect(plan.movement).toEqual({ steps: ['w'] });
    });

    it('applyStructuredBookkeepingPhase applies hp delta', async () => {
        const game = ravineGame();
        await applyStructuredBookkeepingPhase({
            game,
            diff: emptyBookkeepingDiff({
                deltas: [{ sheetId: '0', hp: { current: 4 } }]
            }),
            beatPlan: emptyBeatPlan(),
            presentSlots: [0],
            threadId: 'main'
        });
        expect(game.dnd.sheets['0']!.hp.current).toBe(4);
    });
});

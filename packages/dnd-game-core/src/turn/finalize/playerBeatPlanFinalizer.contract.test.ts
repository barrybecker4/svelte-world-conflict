import { describe, expect, it } from 'vitest';
import { citadelEntryGame, ravineGame } from '../../__tests__/helpers/gameFixtures';
import { emptyBeatPlan } from '../../__tests__/helpers/structuredInputs';
import { finalizePlayerBeatPlan } from './finalizePlayerBeatPlan';

describe('playerBeatPlanFinalizer seam contract', () => {
    it('merges client movement intent into the finalized plan', () => {
        const game = ravineGame();
        const { plan, injected } = finalizePlayerBeatPlan(game, emptyBeatPlan(), {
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
        });
        expect(plan.movement).toEqual({ steps: ['w'] });
        expect(injected.enemyAttacks).toBe(0);
    });

    it('short-circuits on OOC beats without mutating the plan', () => {
        const game = ravineGame();
        const raw = emptyBeatPlan({
            doorStates: [{ from: 'a', to: 'b', open: true }]
        });
        const { plan, injected } = finalizePlayerBeatPlan(game, raw, {
            oocOnlyBeat: true,
            userBatch: [
                {
                    id: 'm1',
                    t: 0,
                    authorSlot: 0,
                    kind: 'ooc',
                    text: 'mark objective',
                    threadId: 'main',
                    movementIntent: { steps: ['w'] }
                }
            ],
            anchorSlot: 0,
            presentSlots: [0]
        });
        expect(plan).toBe(raw);
        expect(plan.movement).toEqual({ status: 'none' });
        expect(injected).toEqual({
            enemyAttacks: 0,
            pcAttacks: 0,
            pcSpells: 0,
            doors: false,
            partyRegroup: false
        });
    });

    it('enriches doorStates from beat-plan movement toward a closed door', () => {
        const game = citadelEntryGame();
        const { plan, injected } = finalizePlayerBeatPlan(
            game,
            emptyBeatPlan({ movement: { steps: ['w'] } }),
            { anchorSlot: 0, presentSlots: [0] }
        );
        expect(plan.movement).toEqual({ steps: ['w'] });
        expect(plan.doorStates?.some(d => d.open)).toBe(true);
        expect(injected.doors).toBe(true);
    });
});

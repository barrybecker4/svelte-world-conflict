import { describe, expect, it } from 'vitest';
import { citadelEntryGame } from '../../__tests__/helpers/gameFixtures';
import { emptyBeatPlan } from '../../__tests__/helpers/structuredInputs';
import {
    applyBeatPlanDoorsAtBeat,
    mergeBeatPlanDoorStatesIntoPlan,
    shouldDeferBeatPlanDoorApply
} from './beatPlanDoors';

describe('beatPlanDoors seam contract', () => {
    it('applyBeatPlanDoorsAtBeat opens a connection on the Exploration map', () => {
        const game = citadelEntryGame();
        const applied = applyBeatPlanDoorsAtBeat(
            game,
            emptyBeatPlan({
                doorStates: [{ from: 'entry-chamber', to: 'trapped-corridor', open: true }]
            }),
            [0],
            0
        );
        expect(applied).toBe(true);
        const conn = game.dnd.explorationMap!.connections.find(
            (c) =>
                (c.from === 'entry-chamber' && c.to === 'trapped-corridor') ||
                (c.from === 'trapped-corridor' && c.to === 'entry-chamber')
        );
        expect(conn?.doorOpen).toBe(true);
    });

    it('applyBeatPlanDoorsAtBeat returns false when door apply is deferred for check rolls', () => {
        const game = citadelEntryGame();
        const plan = emptyBeatPlan({
            rolls: [{ id: 'pick', label: 'Pick lock', kind: 'check', ability: 'DEX', dc: 12 }]
        });
        expect(shouldDeferBeatPlanDoorApply(game, plan, 0)).toBe(true);
        expect(applyBeatPlanDoorsAtBeat(game, plan, [0], 0)).toBe(false);
    });

    it('mergeBeatPlanDoorStatesIntoPlan adds west door from movement steps to the beat plan', () => {
        const game = citadelEntryGame();
        const { plan } = mergeBeatPlanDoorStatesIntoPlan(
            game,
            emptyBeatPlan({ movement: { steps: ['w'] } }),
            0
        );
        expect(plan.doorStates).toEqual([
            { from: 'entry-chamber', to: 'trapped-corridor', open: true }
        ]);
    });
});

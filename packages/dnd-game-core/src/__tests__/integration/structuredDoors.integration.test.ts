import { describe, expect, it } from 'vitest';
import {
    ensureCampaignLevelsState,
    ensureLevelGenerated,
    projectActiveBlueprintMap
} from '../../level/levelState';
import { ravineGame, sunlessBlueprintScenario } from '../helpers/gameFixtures';
import { emptyBeatPlan, emptyBookkeepingDiff } from '../helpers/structuredInputs';
import {
    applyStructuredBookkeepingPhase,
    applyStructuredServerBeat
} from '../../turn/applyStructuredServerBeat';

describe('structured doors integration', () => {
    function citadelEntryGame() {
        const game = ravineGame('entry-chamber');
        ensureCampaignLevelsState(game, sunlessBlueprintScenario, [0], 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        ensureLevelGenerated(game, sunlessBlueprintScenario, 'citadel_l1', [0], undefined, 'a');
        projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });
        return game;
    }

    it('merges beat plan doorStates into bookkeeping via full beat', async () => {
        const game = citadelEntryGame();
        const result = await applyStructuredServerBeat({
            game,
            beatPlan: emptyBeatPlan({
                doorStates: [{ from: 'entry-chamber', to: 'trapped-corridor', open: true }]
            }),
            bookkeepingDiff: emptyBookkeepingDiff()
        });
        expect(result.bookkeeping.policyStats.mergedBeatPlanDoorStates).toBeGreaterThan(0);
        const map = game.dnd.explorationMap!;
        const conn = map.connections.find(
            (c) =>
                (c.from === 'entry-chamber' && c.to === 'trapped-corridor') ||
                (c.from === 'trapped-corridor' && c.to === 'entry-chamber')
        );
        expect(conn?.doorOpen).toBe(true);
    });

    it('infers door open from west movement when bookkeeping omits doors', async () => {
        const game = citadelEntryGame();
        const bookkeeping = await applyStructuredBookkeepingPhase({
            game,
            diff: emptyBookkeepingDiff(),
            beatPlan: emptyBeatPlan({ movement: { steps: ['w'] } }),
            presentSlots: [0],
            threadId: 'main',
            validatedMovement: { status: 'none' }
        });
        expect(bookkeeping.policyStats.mergedBeatPlanDoorStates).toBe(1);
        expect(bookkeeping.appliedDiff.mapUpdate?.doorStates).toEqual([
            { from: 'entry-chamber', to: 'trapped-corridor', open: true }
        ]);
    });
});

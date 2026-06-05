import { describe, expect, it } from 'vitest';
import type { GameRecord, Scenario } from '../../types';
import { ravineGame } from '../helpers/gameFixtures';
import { emptyBeatPlan, emptyBookkeepingDiff } from '../helpers/structuredInputs';
import { applyStructuredBookkeepingPhase } from '../../turn/server/applyStructuredServerBeat';
import { applyStructuredServerBeat } from '../../turn/server/applyStructuredServerBeat';
import {
    ensureCampaignLevelsState,
    ensureLevelGenerated,
    projectActiveBlueprintMap
} from '../../level/levelState';

const sunlessScenario = {
    id: 'sunless-citadel',
    useBlueprintLevels: true,
    startingLevelId: 'ravine_approach'
} as Scenario;

function armoryWithBlockedStairsGame(): GameRecord {
    const game = ravineGame('armory');
    ensureCampaignLevelsState(game, sunlessScenario, [0], 'a');
    ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
    game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
    projectActiveBlueprintMap(game, [0], { '0': 'armory' });
    return game;
}

/** Cross-phase: OOC bookkeeping through policy + structured bookkeeping phase. */
describe('OOC bookkeeping integration', () => {
    it('marks subquest complete from OOC bookkeeping check-off request', async () => {
        const game = ravineGame();
        game.dnd.objectiveProgress = {
            primaryComplete: false,
            subquestsComplete: [],
            revealedObjectiveIds: ['belaks-journal']
        };
        await applyStructuredBookkeepingPhase({
            game,
            diff: emptyBookkeepingDiff({
                objectiveUpdate: { subquestComplete: 'belaks-journal' }
            }),
            beatPlan: emptyBeatPlan(),
            presentSlots: [0],
            threadId: 'main',
            oocOnlyBeat: true,
            narrative: 'OOC: Find Belak\'s journal is now marked complete on the tracker.',
            playerTurns: '[Bar / ooc] Can we check off the find belaks journal objective?'
        });
        expect(game.dnd.objectiveProgress?.subquestsComplete).toContain('belaks-journal');
    });

    it('opens the beat-plan south gate on OOC beats when bookkeeping picks a different door', async () => {
        const game = armoryWithBlockedStairsGame();
        await applyStructuredServerBeat({
            game,
            beatPlan: emptyBeatPlan({
                doorStates: [{ from: 'armory', to: 'descent-stairs', open: true }]
            }),
            bookkeepingDiff: emptyBookkeepingDiff({
                mapUpdate: {
                    doorStates: [{ from: 'entry-chamber', to: 'trapped-corridor', open: true }]
                }
            }),
            presentSlots: [0],
            threadId: 'main',
            oocOnlyBeat: true,
            narrative: 'OOC: The southern passage to the stairs is open now.',
            playerTurns: '[Bar / ooc] The southern direction should be open now'
        });
        const map = game.dnd.explorationMap!;
        const southGate = map.connections.find(
            (c) =>
                (c.from === 'armory' && c.to === 'descent-stairs') ||
                (c.from === 'descent-stairs' && c.to === 'armory')
        );
        expect(southGate?.doorOpen).toBe(true);
        const westDoor = map.connections.find(
            (c) =>
                (c.from === 'entry-chamber' && c.to === 'trapped-corridor') ||
                (c.from === 'trapped-corridor' && c.to === 'entry-chamber')
        );
        expect(westDoor?.doorOpen).not.toBe(true);
    });
});

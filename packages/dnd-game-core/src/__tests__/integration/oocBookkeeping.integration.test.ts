import { describe, expect, it } from 'vitest';
import { createExplorationMap } from '../../map/explorationMap';
import { ravineGame } from '../helpers/gameFixtures';
import { emptyBeatPlan, emptyBookkeepingDiff } from '../helpers/structuredInputs';
import { applyStructuredBookkeepingPhase } from '../../turn/applyStructuredServerBeat';

describe('OOC bookkeeping integration', () => {
    it('strips travel map discovery on OOC beats but applies sheet deltas', async () => {
        const game = ravineGame();
        game.dnd.explorationMap = createExplorationMap([0], {
            id: 'start',
            label: 'Start',
            x: 0,
            y: 0
        })!;
        const hpBefore = game.dnd.sheets['0']!.hp.current;

        await applyStructuredBookkeepingPhase({
            game,
            diff: emptyBookkeepingDiff({
                deltas: [{ sheetId: '0', hp: { current: hpBefore - 2 } }],
                mapUpdate: {
                    discover: [
                        {
                            id: 'north-passage',
                            label: 'North Passage',
                            connectFrom: 'start',
                            connectDirection: 'n'
                        }
                    ]
                },
                visualEntities: [
                    {
                        id: 'phantom',
                        label: 'Phantom',
                        appearance: 'A shadowy figure at the edge of vision.'
                    }
                ]
            }),
            beatPlan: emptyBeatPlan(),
            presentSlots: [0],
            threadId: 'main',
            oocOnlyBeat: true,
            narrative: 'OOC correction',
            playerTurns: '[Bar / ooc] fix hp'
        });

        expect(game.dnd.sheets['0']!.hp.current).toBe(hpBefore - 2);
        expect(game.dnd.explorationMap?.locations['north-passage']).toBeUndefined();
        expect(game.dnd.visualRegistry?.['phantom']).toBeUndefined();
    });

    it('allows custom objectives from OOC bookkeeping', async () => {
        const game = ravineGame();
        await applyStructuredBookkeepingPhase({
            game,
            diff: emptyBookkeepingDiff({
                objectiveUpdate: {
                    customObjectivesAdd: [
                        {
                            id: 'avoid-traps',
                            title: 'Avoid deadly traps',
                            description: 'Stay alive in trapped halls'
                        }
                    ]
                }
            }),
            beatPlan: emptyBeatPlan(),
            presentSlots: [0],
            threadId: 'main',
            oocOnlyBeat: true
        });
        expect(game.dnd.objectiveProgress?.customObjectives).toHaveLength(1);
        expect(game.dnd.objectiveProgress?.revealedObjectiveIds).toContain('avoid-traps');
    });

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
});

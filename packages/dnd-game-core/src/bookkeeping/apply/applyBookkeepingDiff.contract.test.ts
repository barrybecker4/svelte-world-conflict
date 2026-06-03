import { describe, expect, it } from 'vitest';
import { createExplorationMap } from '../../map/explorationMap';
import { ravineGame } from '../../__tests__/helpers/gameFixtures';
import { emptyBookkeepingDiff } from '../../__tests__/helpers/structuredInputs';
import { parseBookkeepingDiff } from '../schema';
import { applyBookkeepingDiff } from './applyBookkeepingDiff';

describe('applyBookkeepingDiff seam contract', () => {
    it('applies Sheet delta and suppresses OOC travel on the Exploration map', () => {
        const game = ravineGame();
        game.dnd.explorationMap = createExplorationMap([0], {
            id: 'start',
            label: 'Start',
            x: 0,
            y: 0
        })!;
        const hpBefore = game.dnd.sheets['0']!.hp.current;
        const diff = parseBookkeepingDiff({
            deltas: [{ sheetId: '0', hp: { current: hpBefore - 2 } }],
            events: [],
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
                    appearance: 'A shadow at the edge of vision.'
                }
            ]
        });

        applyBookkeepingDiff(game, diff!, Date.now(), 'main', { oocOnlyBeat: true });

        expect(game.dnd.sheets['0']!.hp.current).toBe(hpBefore - 2);
        expect(game.dnd.explorationMap?.locations['north-passage']).toBeUndefined();
        expect(game.dnd.visualRegistry?.['phantom']).toBeUndefined();
    });

    it('applies custom objectives from OOC Bookkeeping diff', () => {
        const game = ravineGame();
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            objectiveUpdate: {
                customObjectivesAdd: [
                    {
                        id: 'avoid-traps',
                        title: 'Avoid deadly traps',
                        description: 'Stay alive in trapped halls'
                    }
                ]
            }
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main', { oocOnlyBeat: true });
        expect(game.dnd.objectiveProgress?.customObjectives).toHaveLength(1);
        expect(game.dnd.objectiveProgress?.revealedObjectiveIds).toContain('avoid-traps');
    });
});

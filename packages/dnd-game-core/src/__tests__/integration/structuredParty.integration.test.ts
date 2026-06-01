import { describe, expect, it } from 'vitest';
import { ravineTwoPcGame } from '../helpers/gameFixtures';
import { actionMessage, emptyBeatPlan, emptyBookkeepingDiff } from '../helpers/structuredInputs';
import {
    applyStructuredBeatPlanPhase,
    applyStructuredBookkeepingPhase
} from '../../turn/applyStructuredServerBeat';

describe('structured party integration', () => {
    const splitBeatPlan = () =>
        emptyBeatPlan({
            partyLayout: {
                split: {
                    groups: [
                        { sheetIds: ['0'], actionText: 'Bar goes east' },
                        { sheetIds: ['1'], actionText: 'Withers goes west' }
                    ]
                }
            }
        });

    it('splits party on beat plan then regroups via authorized bookkeeping', async () => {
        const game = ravineTwoPcGame();
        const batch = [actionMessage('Bar goes east while Withers goes west')];

        const beat = applyStructuredBeatPlanPhase({
            game,
            beatPlan: splitBeatPlan(),
            userBatch: batch,
            presentSlots: [0, 1]
        });
        expect(beat.partyResult.changed).toBe(true);
        expect(game.dnd.party!.groups).toHaveLength(2);

        const regroupPlan = emptyBeatPlan({ partyLayout: { regroup: true } });
        await applyStructuredBookkeepingPhase({
            game,
            diff: emptyBookkeepingDiff({ partyRegroup: true }),
            beatPlan: regroupPlan,
            presentSlots: [0, 1],
            threadId: game.dnd.party!.groups[0]!.threadId,
            partyRegrouped: beat.partyResult.regrouped,
            narrative: 'The party regroups.',
            playerTurns: 'We meet back up'
        });
        expect(game.dnd.party!.groups).toHaveLength(1);
    });
});

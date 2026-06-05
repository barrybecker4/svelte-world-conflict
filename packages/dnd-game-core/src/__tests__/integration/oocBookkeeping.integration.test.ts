import { describe, expect, it } from 'vitest';
import { ravineGame } from '../helpers/gameFixtures';
import { emptyBeatPlan, emptyBookkeepingDiff } from '../helpers/structuredInputs';
import { applyStructuredBookkeepingPhase } from '../../turn/server/applyStructuredServerBeat';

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
});

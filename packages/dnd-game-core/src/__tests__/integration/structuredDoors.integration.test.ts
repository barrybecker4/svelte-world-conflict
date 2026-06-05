import { describe, expect, it } from 'vitest';
import { citadelEntryGame } from '../helpers/gameFixtures';
import { emptyBeatPlan, emptyBookkeepingDiff } from '../helpers/structuredInputs';
import { applyStructuredServerBeat } from '../../turn/server/applyStructuredServerBeat';

/** Cross-phase: beat plan doors + bookkeeping policy + map apply in one server beat. */
describe('structured doors integration', () => {
    it('merges beat plan doorStates into bookkeeping via full server beat', async () => {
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
});

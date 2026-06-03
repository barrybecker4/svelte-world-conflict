import { describe, expect, it } from 'vitest';
import { citadelEntryGame } from '../../__tests__/helpers/gameFixtures';
import { emptyBeatPlan, emptyBookkeepingDiff } from '../../__tests__/helpers/structuredInputs';
import { enforceBookkeepingPolicy } from './bookkeepingPolicy';

describe('bookkeepingPolicy seam contract', () => {
    it('merges inferred doorStates from beat plan movement into Bookkeeping diff mapUpdate', () => {
        const game = citadelEntryGame();
        const beatPlan = emptyBeatPlan({ movement: { steps: ['w'] } });
        const { diff, stats } = enforceBookkeepingPolicy(
            emptyBookkeepingDiff(),
            game,
            beatPlan,
            { anchorSlot: 0 }
        );
        expect(stats.mergedBeatPlanDoorStates).toBe(1);
        expect(diff.mapUpdate?.doorStates).toEqual([
            { from: 'entry-chamber', to: 'trapped-corridor', open: true }
        ]);
    });
});

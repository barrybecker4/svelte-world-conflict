import { describe, expect, it } from 'vitest';
import { ravineGame } from '../../__tests__/helpers/gameFixtures';
import { emptyBeatPlan } from '../../__tests__/helpers/structuredInputs';
import { applyBeatPlanDoorsAtMovement } from './beatPlanDoors';

describe('applyBeatPlanDoorsAtMovement', () => {
    it('returns unchanged plan when beat plan has no door states', () => {
        const game = ravineGame();
        const beatPlan = emptyBeatPlan({ movement: { steps: ['e'] } });

        const result = applyBeatPlanDoorsAtMovement(game, beatPlan, 0, [0], []);

        expect(result.beatPlan).toBe(beatPlan);
        expect(result.doorsApplied).toBe(false);
    });
});

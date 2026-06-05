import { describe, expect, it } from 'vitest';
import { ravineGame } from '../helpers/gameFixtures';
import { actionMessage, emptyBeatPlan, emptyBookkeepingDiff } from '../helpers/structuredInputs';
import {
    applyStructuredMovementPhase,
    applyStructuredServerBeat
} from '../../turn/server/applyStructuredServerBeat';

/** Cross-phase: prepare → movement → bookkeeping wiring (not map seam contracts). */
describe('structured movement integration', () => {
    it('prefers client movementIntent when beat plan movement is none', async () => {
        const game = ravineGame('ravine-stairs');
        const result = await applyStructuredServerBeat({
            game,
            beatPlan: emptyBeatPlan(),
            bookkeepingDiff: emptyBookkeepingDiff(),
            userBatch: [actionMessage('Head west.', 0, 'main', { movementIntent: { steps: ['w'] } })]
        });
        expect(result.movement.movementResolution.source).toBe('clientMovementIntent');
        expect(game.dnd.explorationMap!.positions['0']).toBe('old-road');
    });

    it('does not double-apply movement when movementAlreadyApplied is set', async () => {
        const game = ravineGame('ravine-stairs');
        const beat = emptyBeatPlan({ movement: { steps: ['e'] } });
        const first = await applyStructuredServerBeat({
            game,
            beatPlan: beat,
            bookkeepingDiff: emptyBookkeepingDiff()
        });
        expect(first.movement.movementAlreadyApplied).toBe(true);
        game.dnd.explorationMap!.positions['0'] = 'ravine-stairs';

        await applyStructuredMovementPhase({
            game,
            beatPlan: beat,
            presentSlots: [0],
            movementAlreadyApplied: true
        });
        expect(game.dnd.explorationMap!.positions['0']).toBe('ravine-stairs');
    });
});

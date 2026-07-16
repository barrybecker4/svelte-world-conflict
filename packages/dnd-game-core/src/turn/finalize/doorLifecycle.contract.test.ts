import { describe, expect, it } from 'vitest';
import { citadelEntryGame } from '../../__tests__/helpers/gameFixtures';
import { emptyBeatPlan } from '../../__tests__/helpers/structuredInputs';
import { finalizePlayerBeatPlan } from './finalizePlayerBeatPlan';
import { resolveDoorLifecycle } from './doorLifecycle';

describe('doorLifecycle seam contract', () => {
    it('bookkeeping phase merges door states without applying to the map', () => {
        const game = citadelEntryGame();
        const { plan } = finalizePlayerBeatPlan(
            game,
            emptyBeatPlan({ movement: { steps: ['w'] } }),
            { anchorSlot: 0, presentSlots: [0] }
        );
        const beforeOpen = game.dnd.explorationMap?.connections.find(
            c =>
                (c.from === 'entry-chamber' && c.to === 'trapped-corridor') ||
                (c.from === 'trapped-corridor' && c.to === 'entry-chamber')
        )?.doorOpen;

        const result = resolveDoorLifecycle(game, plan, {
            phase: 'bookkeeping',
            presentSlots: [0],
            anchorSlot: 0
        });

        expect(result.doorsApplied).toBe(false);
        expect(result.doorStatesForDiff.some(d => d.open)).toBe(true);
        const afterOpen = game.dnd.explorationMap?.connections.find(
            c =>
                (c.from === 'entry-chamber' && c.to === 'trapped-corridor') ||
                (c.from === 'trapped-corridor' && c.to === 'entry-chamber')
        )?.doorOpen;
        expect(afterOpen).toBe(beforeOpen);
    });

    it('beat phase can apply doors when not deferred by check rolls', () => {
        const game = citadelEntryGame();
        const plan = emptyBeatPlan({
            doorStates: [{ from: 'entry-chamber', to: 'trapped-corridor', open: true }]
        });
        const result = resolveDoorLifecycle(game, plan, {
            phase: 'beat',
            presentSlots: [0],
            anchorSlot: 0
        });
        expect(result.doorsApplied).toBe(true);
        const conn = game.dnd.explorationMap?.connections.find(
            c =>
                (c.from === 'entry-chamber' && c.to === 'trapped-corridor') ||
                (c.from === 'trapped-corridor' && c.to === 'entry-chamber')
        );
        expect(conn?.doorOpen).toBe(true);
    });
});

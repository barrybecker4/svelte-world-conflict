import { describe, expect, it } from 'vitest';
import { parseBookkeepingDiff } from '../bookkeeping/schema';
import { validateAndResolveMovement } from '../turn/apply/applyPlayerBeatPlan';
import { ravineGame } from '../__tests__/helpers/gameFixtures';
import { emptyBeatPlan } from '../__tests__/helpers/structuredInputs';
import { createExplorationMap } from './explorationMap';
import {
    applyValidatedPlayerMovement,
    hasGameMapUpdateContent,
    pickOocAllowedMapUpdate,
    resolveGameMapUpdate
} from './applyGameMapUpdate';

describe('applyGameMapUpdate seam contract', () => {
    it('pickOocAllowedMapUpdate keeps only doorStates and entityStates', () => {
        const trimmed = pickOocAllowedMapUpdate({
            discover: [{ id: 'x', label: 'X', connectFrom: 'a', connectDirection: 'n' }],
            move: [{ slot: '0', locationId: 'b' }],
            doorStates: [{ from: 'a', to: 'b', open: true }],
            entityStates: [{ entityId: 'gob-1', state: 'defeated' }]
        });
        expect(trimmed?.discover).toBeUndefined();
        expect(trimmed?.move).toBeUndefined();
        expect(trimmed?.doorStates).toHaveLength(1);
        expect(trimmed?.entityStates).toHaveLength(1);
    });

    it('resolveGameMapUpdate strips travel fields on OOC beats', () => {
        const game = ravineGame();
        game.dnd.explorationMap = createExplorationMap([0], {
            id: 'start',
            label: 'Start',
            x: 0,
            y: 0
        })!;
        const diff = parseBookkeepingDiff({
            deltas: [],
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
            }
        });
        const resolved = resolveGameMapUpdate(game, diff!.mapUpdate, { oocOnlyBeat: true });
        expect(resolved?.discover).toBeUndefined();
        expect(resolved?.doorStates).toBeUndefined();
    });

    it('applyValidatedPlayerMovement updates blueprint position from beat plan steps', () => {
        const game = ravineGame('ravine-stairs');
        const resolution = validateAndResolveMovement(
            game,
            emptyBeatPlan({ movement: { steps: ['e'] } }),
            [0]
        ).resolution;
        expect(resolution.status).toBe('accepted');
        if (resolution.status !== 'accepted') return;

        applyValidatedPlayerMovement(game, resolution, [0]);
        expect(game.dnd.explorationMap!.positions['0']).toBe('twisted-grove');
    });

    it('hasGameMapUpdateContent treats movement-only updates as bookkeeping-empty in blueprint mode', () => {
        const game = ravineGame('ravine-stairs');
        const moveOnly = { move: [{ slot: '0', locationId: 'twisted-grove' }] };
        expect(hasGameMapUpdateContent(game, moveOnly, 'movement')).toBe(true);
        expect(hasGameMapUpdateContent(game, moveOnly, 'bookkeeping')).toBe(false);
    });
});

import { describe, expect, it } from 'vitest';
import { stateToPositionSnapshot } from './snapshotInterpolation';
import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';

describe('stateToPositionSnapshot', () => {
    it('maps ships and photons to entities and projectiles', () => {
        const state = {
            tick: 12,
            ships: {
                0: { x: 10, y: 20, angle: 1, vx: 2, vy: 3 },
                1: { x: 40, y: 50, angle: 0, vx: 0, vy: 0 }
            },
            photons: [{ id: 'p1', x: 7, y: 8, vx: 1, vy: -1 }]
        } as unknown as SpaceWarState;

        expect(stateToPositionSnapshot(state)).toEqual({
            tick: 12,
            entities: {
                0: { x: 10, y: 20, angle: 1, vx: 2, vy: 3 },
                1: { x: 40, y: 50, angle: 0, vx: 0, vy: 0 }
            },
            projectiles: [{ id: 'p1', x: 7, y: 8, vx: 1, vy: -1 }]
        });
    });
});

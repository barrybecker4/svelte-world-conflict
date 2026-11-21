import { describe, expect, it } from 'vitest';
import { playerViewPoint } from '#lib/game/ui/spectatorView.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

describe('playerViewPoint', () => {
    it('targets the player HQ', () => {
        const state = makeTestState(2);
        const hq = Object.values(state.structures).find(s => s.owner === 1 && s.type === 'hq')!;
        expect(playerViewPoint(state, 1)).toEqual({ x: hq.x, y: hq.y });
    });

    it('falls back to the army centroid without an HQ', () => {
        const state = makeTestState(2);
        for (const id of Object.keys(state.structures)) {
            if (state.structures[id]!.owner === 1) delete state.structures[id];
        }
        const units = Object.values(state.units).filter(u => u.owner === 1);
        units.forEach((u, i) => {
            u.x = 100 + i * 20;
            u.y = 200;
        });
        const expectedX = units.reduce((sum, u) => sum + u.x, 0) / units.length;
        expect(playerViewPoint(state, 1)).toEqual({ x: expectedX, y: 200 });
    });

    it('returns null when the player has nothing left', () => {
        const state = makeTestState(2);
        for (const id of Object.keys(state.structures)) {
            if (state.structures[id]!.owner === 1) delete state.structures[id];
        }
        for (const id of Object.keys(state.units)) {
            if (state.units[id]!.owner === 1) delete state.units[id];
        }
        expect(playerViewPoint(state, 1)).toBeNull();
    });
});

import { describe, expect, it } from 'vitest';
import { buildTable } from '$lib/game/table/geometry';
import { WEB_HOCKEY_CONSTANTS } from '$lib/game/constants/gameConstants';
import {
    containPuckOrScore,
    pointInPolygon,
    sweepMalletMove
} from '$lib/game/physics/puckPhysics';
import type { MalletState } from '$lib/game/entities/gameTypes';

describe('puck containment', () => {
    it('keeps a puck that escaped a hex corner inside the table', () => {
        const table = buildTable(3);
        const v = table.vertices[0]!;
        const puck = {
            x: v.x * 1.4,
            y: v.y * 1.4,
            vx: v.x,
            vy: v.y
        };
        expect(pointInPolygon(puck.x, puck.y, table.vertices)).toBe(false);

        const result = containPuckOrScore(puck, table, WEB_HOCKEY_CONSTANTS.PUCK_RADIUS);
        expect(result.scored).toBeNull();
        expect(pointInPolygon(puck.x, puck.y, table.vertices)).toBe(true);
    });

    it('scores when puck leaves through a goal mouth', () => {
        const table = buildTable(3);
        const goal = table.goals[0]!;
        const puck = {
            x: goal.midX + goal.outwardX * 40,
            y: goal.midY + goal.outwardY * 40,
            vx: goal.outwardX * 200,
            vy: goal.outwardY * 200
        };
        const result = containPuckOrScore(puck, table, WEB_HOCKEY_CONSTANTS.PUCK_RADIUS);
        expect(result.scored).toBe(goal.slotIndex);
    });
});

describe('sweepMalletMove', () => {
    it('registers a hit when the mallet tunnels through the puck in one sample', () => {
        const table = buildTable(2);
        const puck = { x: 0, y: 0, vx: 0, vy: 0 };
        const mallet: MalletState = {
            slotIndex: 0,
            x: -80,
            y: 0,
            vx: 900,
            vy: 0,
            active: true
        };

        // Without sweeping, a teleport from x=-80 to x=+80 never overlaps at the
        // endpoints (sum radii = 42). Sweep must catch the mid-path contact.
        const closing = sweepMalletMove(puck, mallet, 80, 0, table);

        expect(closing).toBeGreaterThan(0);
        expect(mallet.x).toBe(80);
        expect(mallet.y).toBe(0);
        expect(Math.hypot(puck.vx, puck.vy)).toBeGreaterThan(100);
        // Puck should have been driven to the right.
        expect(puck.x).toBeGreaterThan(0);
    });
});

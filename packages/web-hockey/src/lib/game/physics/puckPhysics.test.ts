import { describe, expect, it } from 'vitest';
import { buildTable } from '$lib/game/table/geometry';
import { WEB_HOCKEY_CONSTANTS } from '$lib/game/constants/gameConstants';
import {
    containPuckOrScore,
    pointInPolygon
} from '$lib/game/physics/puckPhysics';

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

import { describe, expect, it } from 'vitest';
import { buildTable } from '#lib/game/table/buildTable.js';
import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { detectGoalScore } from '#lib/game/physics/goalCrossing.js';

describe('detectGoalScore', () => {
    it('scores on strict outward crossing through the Goal mouth', () => {
        const table = buildTable(2);
        const goal = table.goals[0]!;
        const r = WEB_HOCKEY_CONSTANTS.PUCK_RADIUS;
        const prevX = goal.midX - goal.outwardX * (r * 0.5);
        const prevY = goal.midY - goal.outwardY * (r * 0.5);
        const puck = {
            x: goal.midX + goal.outwardX * (r * 0.5),
            y: goal.midY + goal.outwardY * (r * 0.5),
            vx: goal.outwardX * 200,
            vy: goal.outwardY * 200
        };
        expect(detectGoalScore(puck, prevX, prevY, table.goals, r)).toBe(goal.slotIndex);
    });

    it('does not score when near the mouth without crossing', () => {
        const table = buildTable(2);
        const goal = table.goals[0]!;
        const r = WEB_HOCKEY_CONSTANTS.PUCK_RADIUS;
        const puck = {
            x: goal.midX - goal.outwardX * (r * 0.25),
            y: goal.midY - goal.outwardY * (r * 0.25),
            vx: 0,
            vy: 0
        };
        expect(detectGoalScore(puck, puck.x, puck.y, table.goals, r)).toBeNull();
    });

    it('ignores sealed Goals', () => {
        const table = buildTable(2);
        const goal = table.goals[0]!;
        goal.sealed = true;
        const r = WEB_HOCKEY_CONSTANTS.PUCK_RADIUS;
        const prevX = goal.midX - goal.outwardX * (r * 0.5);
        const prevY = goal.midY - goal.outwardY * (r * 0.5);
        const puck = {
            x: goal.midX + goal.outwardX * (r * 0.5),
            y: goal.midY + goal.outwardY * (r * 0.5),
            vx: goal.outwardX * 200,
            vy: goal.outwardY * 200
        };
        expect(detectGoalScore(puck, prevX, prevY, table.goals, r)).toBeNull();
    });
});

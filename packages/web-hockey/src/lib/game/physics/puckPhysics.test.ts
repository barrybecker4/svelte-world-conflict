import { describe, expect, it } from 'vitest';
import { buildTable } from '#lib/game/table/buildTable.js';
import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import {
    containPuck,
    integratePuck,
    pointInPolygon
} from '#lib/game/physics/puckPhysics.js';
import { sweepMalletMove } from '#lib/game/physics/malletContact.js';
import type { MalletState } from '#lib/game/entities/gameTypes.js';
import { frictionValue } from '#lib/game/constants/gameConstants.js';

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

        const wallImpact = containPuck(puck, table, WEB_HOCKEY_CONSTANTS.PUCK_RADIUS);
        expect(wallImpact).toBeGreaterThanOrEqual(0);
        expect(pointInPolygon(puck.x, puck.y, table.vertices)).toBe(true);
    });

    it('does not score when puck is outside through a goal mouth', () => {
        const table = buildTable(3);
        const goal = table.goals[0]!;
        const puck = {
            x: goal.midX + goal.outwardX * 40,
            y: goal.midY + goal.outwardY * 40,
            vx: goal.outwardX * 200,
            vy: goal.outwardY * 200
        };
        containPuck(puck, table, WEB_HOCKEY_CONSTANTS.PUCK_RADIUS);
        expect(pointInPolygon(puck.x, puck.y, table.vertices)).toBe(true);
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

        const closing = sweepMalletMove(puck, mallet, 80, 0, table);

        expect(closing).toBeGreaterThan(0);
        expect(mallet.x).toBe(80);
        expect(mallet.y).toBe(0);
        expect(Math.hypot(puck.vx, puck.vy)).toBeGreaterThan(100);
        expect(puck.x).toBeGreaterThan(0);
    });
});

describe('puck friction presets', () => {
    it('none keeps speed; high decays faster than normal', () => {
        const dt = WEB_HOCKEY_CONSTANTS.TICK_MS / 1000;
        const ticks = 90;

        function coast(friction: number): number {
            const puck = { x: 0, y: 0, vx: 200, vy: 0 };
            for (let i = 0; i < ticks; i++) integratePuck(puck, dt, friction);
            return Math.hypot(puck.vx, puck.vy);
        }

        const noneSpeed = coast(frictionValue('none'));
        const normalSpeed = coast(frictionValue('normal'));
        const highSpeed = coast(frictionValue('high'));

        expect(noneSpeed).toBeCloseTo(200, 5);
        expect(normalSpeed).toBeLessThan(noneSpeed * 0.9);
        expect(highSpeed).toBeLessThan(normalSpeed * 0.5);
    });
});

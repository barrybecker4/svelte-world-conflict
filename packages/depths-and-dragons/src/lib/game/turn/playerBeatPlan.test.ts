import { describe, expect, it } from 'vitest';
import {
    beatPlanParseFailureReason,
    emptyBeatPlan,
    isMovementNone,
    parsePlayerBeatPlan
} from './playerBeatPlan';

describe('parsePlayerBeatPlan', () => {
    it('parses movement none and rolls', () => {
        const plan = parsePlayerBeatPlan({
            movement: { status: 'none' },
            rolls: [
                {
                    id: 'r1',
                    label: 'Bari attack',
                    kind: 'attack',
                    sheetId: '0',
                    vsAc: 13
                }
            ]
        });
        expect(plan).not.toBeNull();
        expect(isMovementNone(plan!.movement)).toBe(true);
        expect(plan!.rolls).toHaveLength(1);
    });

    it('coerces compass step directions', () => {
        const plan = parsePlayerBeatPlan({
            movement: { steps: ['east', 'north'] },
            rolls: []
        });
        expect(plan).not.toBeNull();
        if (isMovementNone(plan!.movement)) throw new Error('expected intent');
        expect(plan!.movement.steps).toEqual(['e', 'n']);
    });

    it('unwraps nested beatPlan key', () => {
        const plan = parsePlayerBeatPlan({
            beatPlan: {
                movement: { status: 'none' },
                rolls: []
            }
        });
        expect(plan).not.toBeNull();
    });
});

describe('emptyBeatPlan', () => {
    it('returns safe defaults', () => {
        const plan = emptyBeatPlan();
        expect(isMovementNone(plan.movement)).toBe(true);
        expect(plan.rolls).toEqual([]);
    });
});

describe('beatPlanParseFailureReason', () => {
    it('reports schema errors for invalid movement', () => {
        const reason = beatPlanParseFailureReason({ movement: { steps: ['up'] }, rolls: [] });
        expect(reason.length).toBeGreaterThan(0);
    });

    it('returns empty string for valid plan', () => {
        expect(beatPlanParseFailureReason({ movement: { status: 'none' }, rolls: [] })).toBe('');
    });
});

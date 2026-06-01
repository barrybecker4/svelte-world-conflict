import { describe, expect, it } from 'vitest';
import { MAX_ROLLS_PER_TURN } from './dice';
import {
    parseRollPlan,
    rollPlanParseFailureReason,
    unwrapRollPlanRoot
} from './rollPlanSchema';

describe('unwrapRollPlanRoot', () => {
    it('unwraps nested response keys', () => {
        expect(
            unwrapRollPlanRoot({
                response: { rolls: [{ id: 'r1', label: 'Hit', kind: 'attack' }] }
            })
        ).toEqual({ rolls: [{ id: 'r1', label: 'Hit', kind: 'attack' }] });
    });

    it('returns raw when rolls array is at top level', () => {
        const raw = { rolls: [] };
        expect(unwrapRollPlanRoot(raw)).toBe(raw);
    });
});

describe('parseRollPlan', () => {
    it('parses valid rolls with coerced numbers and abilities', () => {
        const plan = parseRollPlan({
            rolls: [
                {
                    id: 'a1',
                    label: 'Strike',
                    kind: 'attack',
                    sheetId: 0,
                    ability: 'str',
                    modifier: '3',
                    vsAc: '14'
                }
            ]
        });
        expect(plan).not.toBeNull();
        expect(plan!.rolls[0]).toMatchObject({
            id: 'a1',
            sheetId: '0',
            ability: 'STR',
            modifier: 3,
            vsAc: 14
        });
    });

    it('rejects invalid ability keys', () => {
        const plan = parseRollPlan({
            rolls: [{ id: 'r1', label: 'Check', kind: 'check', ability: 'luck' }]
        });
        expect(plan!.rolls[0]!.ability).toBeUndefined();
    });

    it('rejects more than MAX_ROLLS_PER_TURN rolls', () => {
        const rolls = Array.from({ length: MAX_ROLLS_PER_TURN + 1 }, (_, i) => ({
            id: `r${i}`,
            label: 'x',
            kind: 'check' as const
        }));
        expect(parseRollPlan({ rolls })).toBeNull();
        expect(rollPlanParseFailureReason({ rolls }).length).toBeGreaterThan(0);
    });

    it('returns null for non-object input', () => {
        expect(parseRollPlan(null)).toBeNull();
        expect(rollPlanParseFailureReason('nope').length).toBeGreaterThan(0);
    });
});

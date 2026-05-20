import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '../src/lib/game/types';
import { shouldPlanRollsForBatch } from '../src/lib/game/dice/deriveOnDemandRolls';
import { parseRollPlan, rollPlanParseFailureReason } from './rollPlan';

describe('shouldPlanRollsForBatch', () => {
    it('returns false for OOC-only batches', () => {
        const batch: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'ooc',
                text: 'Can Druidica advance to level 2?'
            }
        ];
        expect(shouldPlanRollsForBatch(batch)).toBe(false);
    });

    it('returns true when an action attacks', () => {
        expect(
            shouldPlanRollsForBatch([
                { id: '1', t: 1, authorSlot: 0, kind: 'action', text: 'I attack the goblin' }
            ])
        ).toBe(true);
    });
});

describe('parseRollPlan', () => {
    it('parses valid roll plan', () => {
        const plan = parseRollPlan({
            rolls: [
                {
                    id: 'r1',
                    label: 'Briana attack',
                    kind: 'attack',
                    sheetId: '0',
                    vsAc: 13
                }
            ]
        });
        expect(plan?.rolls).toHaveLength(1);
        expect(plan?.rolls[0]?.sheetId).toBe('0');
    });

    it('unwraps nested response', () => {
        const plan = parseRollPlan({
            response: { rolls: [{ id: 'r1', label: 'Goblin attack', kind: 'attack', modifier: 4, vsAc: 12 }] }
        });
        expect(plan?.rolls[0]?.modifier).toBe(4);
    });

    it('returns null for invalid plan', () => {
        expect(parseRollPlan({ rolls: [{ id: 'r1', kind: 'invalid' }] })).toBeNull();
        expect(rollPlanParseFailureReason({ rolls: [{ id: 'r1', kind: 'invalid' }] })).toContain('kind');
    });
});

import { describe, it, expect } from 'vitest';
import { validateBookkeepingDiff } from './bookkeepingValidation';
import type { BookkeepingDiff } from '../src/lib/game/bookkeeping/bookkeeping';
import type { PlayerBeatPlan } from '../src/lib/game/turn/playerBeatPlan';

describe('validateBookkeepingDiff', () => {
    it('warns when beat plan lists spellCasts but no spellSlotUse', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            spellCasts: [{ sheetId: '0', spellLevel: 1 }]
        };
        const warnings = validateBookkeepingDiff('', diff, { beatPlan });
        expect(warnings.some((w) => w.code === 'spell_cast_planned_no_slot_delta')).toBe(true);
    });

    it('no warning when spellSlotUse matches beat plan', () => {
        const diff: BookkeepingDiff = {
            deltas: [{ sheetId: '0', spellSlotUse: { level: 1 } }],
            events: []
        };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            spellCasts: [{ sheetId: '0', spellLevel: 1 }]
        };
        const warnings = validateBookkeepingDiff('', diff, { beatPlan });
        expect(warnings.some((w) => w.code === 'spell_cast_planned_no_slot_delta')).toBe(false);
        expect(warnings.some((w) => w.code === 'spell_cast_plan_mismatch')).toBe(false);
    });

    it('warns when beat plan requests regroup but diff omits partyRegroup', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            partyLayout: { regroup: true }
        };
        const warnings = validateBookkeepingDiff('', diff, { beatPlan });
        expect(warnings.some((w) => w.code === 'regroup_planned_not_in_diff')).toBe(true);
    });

    it('returns no warnings without beat plan context', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [],
            partyRegroup: true
        };
        expect(validateBookkeepingDiff('Bari takes damage.', diff)).toEqual([]);
    });
});

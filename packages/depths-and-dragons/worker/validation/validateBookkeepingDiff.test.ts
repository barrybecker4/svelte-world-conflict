/** Re-export suite lives in @dnd/game-core; keep worker import path smoke-tested. */
import { describe, it, expect } from 'vitest';
import { validateBookkeepingDiff } from './validateBookkeepingDiff';
import type { BookkeepingDiff } from '@dnd/game-core/bookkeeping/schema';
import type { PlayerBeatPlan } from '@dnd/game-core/turn/plan/playerBeatPlan';

describe('validateBookkeepingDiff (worker re-export)', () => {
    it('warns when beat plan lists spellCasts but no spellSlotUse', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            spellCasts: [{ sheetId: '0', spellLevel: 1 }]
        };
        const warnings = validateBookkeepingDiff('', diff, { beatPlan });
        expect(warnings.some(w => w.code === 'spell_cast_planned_no_slot_delta')).toBe(true);
    });
});

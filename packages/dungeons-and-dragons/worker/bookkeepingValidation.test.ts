import { describe, it, expect } from 'vitest';
import { validateBookkeepingDiff } from './bookkeepingValidation';
import type { BookkeepingDiff } from '../src/lib/game/bookkeeping';

describe('validateBookkeepingDiff', () => {
    it('warns when narrative mentions HP but no hp delta', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [{ kind: 'combat', text: 'Kobold attacks', actors: ['Kobold'] }]
        };
        const warnings = validateBookkeepingDiff('Briana takes a hit. HP 8/10.', diff);
        expect(warnings.some((w) => w.code === 'hp_mentioned_no_delta')).toBe(true);
    });

    it('no hp warning when delta present', () => {
        const diff: BookkeepingDiff = {
            deltas: [{ sheetId: '0', hp: { current: 8 } }],
            events: []
        };
        const warnings = validateBookkeepingDiff('Briana HP 8/10.', diff);
        expect(warnings.some((w) => w.code === 'hp_mentioned_no_delta')).toBe(false);
    });

    it('warns when event text mentions HP without delta', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [{ kind: 'combat', text: 'Briana: HP 8/10', actors: ['Briana'] }]
        };
        const warnings = validateBookkeepingDiff('The fight continues.', diff);
        expect(warnings.some((w) => w.code === 'event_hp_without_delta')).toBe(true);
    });
});

import { describe, it, expect } from 'vitest';
import { validateBookkeepingDiff } from './bookkeepingValidation';
import type { BookkeepingDiff } from '../src/lib/game/bookkeeping/bookkeeping';
import { createStarterSheet } from '../src/lib/game/lifecycle/phases';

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

    it('warns when narrative awards XP but no xp delta', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [{ kind: 'combat', text: 'Goblins defeated', actors: ['Goblin'] }]
        };
        const warnings = validateBookkeepingDiff('Each of you gains 25 XP.', diff);
        expect(warnings.some((w) => w.code === 'xp_mentioned_no_delta')).toBe(true);
    });

    it('no xp warning when xpAdd present', () => {
        const diff: BookkeepingDiff = {
            deltas: [{ sheetId: '0', xpAdd: 25 }],
            events: []
        };
        const warnings = validateBookkeepingDiff('Each gains 25 XP.', diff);
        expect(warnings.some((w) => w.code === 'xp_mentioned_no_delta')).toBe(false);
    });

    it('warns when narrative charges coin but no currency delta', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [{ kind: 'social', text: 'Room at the tavern', actors: ['Bartender'] }]
        };
        const warnings = validateBookkeepingDiff(
            'The bartender charges you 5 gp for a room and 2 gp for drinks.',
            diff
        );
        expect(warnings.some((w) => w.code === 'currency_mentioned_no_delta')).toBe(true);
    });

    it('no currency warning when goldAdd present', () => {
        const diff: BookkeepingDiff = {
            deltas: [{ sheetId: '0', goldAdd: -7 }],
            events: []
        };
        const warnings = validateBookkeepingDiff(
            'The bartender charges you 5 gp for a room and 2 gp for drinks.',
            diff
        );
        expect(warnings.some((w) => w.code === 'currency_mentioned_no_delta')).toBe(false);
    });

    it('does not warn on figurative cast your eyes over spell books', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const warnings = validateBookkeepingDiff(
            'You cast your eyes over the ancient spell books on the pedestals.',
            diff,
            { sheets: { '0': createStarterSheet(0, 'Elara', 'Wizard', 'Elf') } }
        );
        expect(warnings.some((w) => w.code === 'spell_cast_no_slot_delta')).toBe(false);
    });

    it('does not warn on generic NPC cast phrasing', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const warnings = validateBookkeepingDiff(
            'The goblin shaman casts a spell and green light flares.',
            diff,
            { sheets: { '0': createStarterSheet(0, 'Elara', 'Wizard', 'Elf') } }
        );
        expect(warnings.some((w) => w.code === 'spell_cast_no_slot_delta')).toBe(false);
    });

    it('warns when narrative names a PC casting a known leveled spell', () => {
        const sheet = createStarterSheet(0, 'Elara', 'Wizard', 'Elf');
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const warnings = validateBookkeepingDiff(
            'Elara casts Magic Missile; three darts streak toward the goblin.',
            diff,
            { sheets: { '0': sheet } }
        );
        expect(warnings.some((w) => w.code === 'spell_cast_no_slot_delta')).toBe(true);
    });

    it('no spell warning when slot use filtered intentionally', () => {
        const sheet = createStarterSheet(0, 'Elara', 'Wizard', 'Elf');
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const warnings = validateBookkeepingDiff(
            'Elara casts Magic Missile at the goblin.',
            diff,
            { sheets: { '0': sheet }, spellSlotUseFiltered: true }
        );
        expect(warnings.some((w) => w.code === 'spell_cast_no_slot_delta')).toBe(false);
    });

    it('does not warn when travel direction overrides wrong connectDirection on discover', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [],
            mapUpdate: {
                discover: [
                    {
                        id: 'north-passage',
                        label: 'North Passage',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 'w'
                    }
                ]
            }
        };
        const warnings = validateBookkeepingDiff(
            'The party pushes east along the ravine edge.',
            diff,
            { playerTurns: '[Bar / action] go east' }
        );
        expect(warnings.some((w) => w.code === 'map_direction_mismatch')).toBe(false);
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

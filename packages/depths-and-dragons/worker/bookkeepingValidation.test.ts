import { describe, it, expect } from 'vitest';
import { validateBookkeepingDiff } from './bookkeepingValidation';
import { repairMissingObjectiveReveal } from '../src/lib/game/bookkeeping/objectiveBookkeeping';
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

    it('warns when narrative introduces a hidden objective without objectiveReveal', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const warnings = validateBookkeepingDiff(
            'Aria explains the party must retrieve the stolen sapling and return it to the grove above.',
            diff,
            {
                scenario: {
                    id: 'sunless-citadel',
                    title: 'The Sunless Citadel',
                    systemPromptIntro: '',
                    openingNarration: '',
                    suggestedClasses: [],
                    primaryObjective: {
                        id: 'recover-sapling',
                        title: 'Recover the stolen sapling',
                        description:
                            'The party secures the enchanted sapling stolen from the grove above and escapes the citadel with it alive.'
                    },
                    subquestObjectives: [],
                    outcomes: { success: '', failure: '' },
                    failureConditions: []
                },
                objectiveProgress: {
                    primaryComplete: false,
                    subquestsComplete: [],
                    revealedObjectiveIds: []
                }
            }
        );
        expect(warnings.some((w) => w.code === 'objective_introduced_no_reveal')).toBe(true);
    });

    it('does not warn when repair fixes invalid objectiveRevealIds', () => {
        const narrative =
            'Kaelith says your objective is to retrieve the sapling from the fungal grove deep in the citadel.';
        const ctx = {
            scenario: {
                id: 'sunless-citadel',
                title: 'The Sunless Citadel',
                systemPromptIntro: '',
                openingNarration: '',
                suggestedClasses: [],
                primaryObjective: {
                    id: 'recover-sapling',
                    title: 'Recover the stolen sapling',
                    description: 'Recover the sapling from the citadel.'
                },
                subquestObjectives: [],
                outcomes: { success: '', failure: '' },
                failureConditions: []
            },
            objectiveProgress: {
                primaryComplete: false,
                subquestsComplete: [],
                revealedObjectiveIds: []
            }
        };
        const repaired = repairMissingObjectiveReveal(
            {
                deltas: [],
                events: [],
                objectiveUpdate: { objectiveRevealIds: ['Retrieve the sapling'] }
            },
            narrative,
            ctx.scenario,
            ctx.objectiveProgress
        );
        const warnings = validateBookkeepingDiff(narrative, repaired, ctx);
        expect(repaired.objectiveUpdate?.objectiveReveal).toBe('recover-sapling');
        expect(warnings.some((w) => w.code === 'objective_introduced_no_reveal')).toBe(false);
    });

    it('does not warn when repaired diff includes objectiveReveal', () => {
        const narrative =
            'Aria explains the party must retrieve the stolen sapling and return it to the grove above.';
        const ctx = {
            scenario: {
                id: 'sunless-citadel',
                title: 'The Sunless Citadel',
                systemPromptIntro: '',
                openingNarration: '',
                suggestedClasses: [],
                primaryObjective: {
                    id: 'recover-sapling',
                    title: 'Recover the stolen sapling',
                    description:
                        'The party secures the enchanted sapling stolen from the grove above and escapes the citadel with it alive.'
                },
                subquestObjectives: [],
                outcomes: { success: '', failure: '' },
                failureConditions: []
            },
            objectiveProgress: {
                primaryComplete: false,
                subquestsComplete: [],
                revealedObjectiveIds: []
            }
        };
        const rawDiff: BookkeepingDiff = { deltas: [], events: [] };
        const repaired = repairMissingObjectiveReveal(
            rawDiff,
            narrative,
            ctx.scenario,
            ctx.objectiveProgress
        );
        const warnings = validateBookkeepingDiff(narrative, repaired, ctx);
        expect(warnings.some((w) => w.code === 'objective_introduced_no_reveal')).toBe(false);
    });

    it('does not warn when OOC repair adds custom objectives', () => {
        const playerTurns =
            '[Bar / ooc] Add objectives like "navigate treacherous tunnels and avoid deadly traps".';
        const repaired = repairMissingObjectiveReveal(
            { deltas: [], events: [] },
            'Done — that objective is on your tracker.',
            {
                id: 'sunless-citadel',
                title: 'The Sunless Citadel',
                systemPromptIntro: '',
                openingNarration: '',
                suggestedClasses: [],
                primaryObjective: {
                    id: 'recover-sapling',
                    title: 'Recover the stolen sapling',
                    description: 'Recover the sapling.'
                },
                subquestObjectives: [],
                outcomes: { success: '', failure: '' },
                failureConditions: []
            },
            {
                primaryComplete: false,
                subquestsComplete: [],
                revealedObjectiveIds: []
            },
            { playerTurns, oocOnlyBeat: true }
        );
        const warnings = validateBookkeepingDiff(
            'Done — that objective is on your tracker.',
            repaired,
            { playerTurns }
        );
        expect(repaired.objectiveUpdate?.customObjectivesAdd?.length).toBeGreaterThan(0);
        expect(warnings.some((w) => w.code === 'objective_introduced_no_reveal')).toBe(false);
    });
});

import { describe, it, expect } from 'vitest';
import { parseBookkeepingDiff } from '../bookkeeping/schema';
import { mergeObjectiveCompletionsIntoBookkeepingDiff } from './objectiveSync';
import { getScenarioById } from './scenarios';
import { createInitialDndState } from '../lifecycle/phases';
import { applyObjectiveUpdate, createInitialObjectiveProgress } from './objectiveProgress';

describe('objectiveSync', () => {
    const scenario = getScenarioById('sunless-citadel')!;

    it('merges beat plan subquest ids into bookkeeping objectiveUpdate', () => {
        const diff = mergeObjectiveCompletionsIntoBookkeepingDiff(
            { deltas: [], events: [] },
            scenario,
            { movement: { status: 'none' }, rolls: [], objectivesComplete: ['rescue-captives'] }
        );
        expect(diff.objectiveUpdate?.subquestComplete).toBe('rescue-captives');
    });

    it('merges beat plan primary completion when completion gate is satisfied', () => {
        const dnd = createInitialDndState('sunless-citadel', [
            { slotIndex: 0, name: 'Hero', color: '#f00' }
        ]);
        dnd.campaignLevels = {
            activeLevelId: 'ravine_approach',
            mode: 'blueprint',
            levelsById: {}
        };
        dnd.sheets['0'].inventory = [{ id: 'enchanted-sapling', name: 'Enchanted Sapling', quantity: 1 }];
        const game = {
            gameId: 'test',
            status: 'ACTIVE' as const,
            lastUpdateAt: Date.now(),
            dnd
        };
        const diff = mergeObjectiveCompletionsIntoBookkeepingDiff(
            { deltas: [], events: [] },
            scenario,
            {
                movement: { status: 'none' },
                rolls: [],
                objectivesComplete: ['recover-sapling']
            },
            game
        );
        expect(diff.objectiveUpdate?.primaryComplete).toBe(true);
    });
});

describe('objectiveUpdate schema aliases', () => {
    it('accepts subquestsComplete array from LLM output', () => {
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            objectiveUpdate: {
                subquestsComplete: ['rescue-captives', 'belaks-journal']
            }
        });
        expect(diff?.objectiveUpdate?.subquestComplete).toBe('rescue-captives');
        expect(diff?.objectiveUpdate?.subquestCompleteIds).toEqual(['belaks-journal']);
    });
});

describe('objectiveProgress customObjectives preservation', () => {
    const scenario = getScenarioById('sunless-citadel')!;

    it('keeps custom objectives when marking a subquest complete', () => {
        let progress = applyObjectiveUpdate(createInitialObjectiveProgress(), scenario, {
            customObjectivesAdd: [
                {
                    id: 'avoid-traps',
                    title: 'Avoid deadly traps',
                    description: 'Navigate treacherous tunnels safely'
                }
            ]
        });
        progress = applyObjectiveUpdate(progress, scenario, {
            subquestComplete: 'rescue-captives'
        });
        expect(progress.customObjectives).toHaveLength(1);
        expect(progress.subquestsComplete).toContain('rescue-captives');
    });
});

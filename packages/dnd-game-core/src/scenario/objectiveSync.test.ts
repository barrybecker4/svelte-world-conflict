import { describe, it, expect } from 'vitest';
import { parseBookkeepingDiff } from '../bookkeeping/bookkeeping';
import { mergeObjectiveCompletionsIntoBookkeepingDiff } from './objectiveSync';
import { getScenarioById } from './scenarios';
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

    it('merges beat plan primary completion', () => {
        const diff = mergeObjectiveCompletionsIntoBookkeepingDiff(
            { deltas: [], events: [] },
            scenario,
            {
                movement: { status: 'none' },
                rolls: [],
                objectivesComplete: ['recover-sapling']
            }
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

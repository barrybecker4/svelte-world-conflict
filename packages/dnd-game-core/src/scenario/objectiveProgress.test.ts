import { describe, it, expect } from 'vitest';
import {
    applyObjectiveUpdate,
    createInitialObjectiveProgress,
    formatObjectivesForPrompt,
    formatObjectivesKnownToPartyForPrompt,
    isScenarioComplete,
    pendingOutcome,
    migrateRevealedObjectives,
    normalizeObjectiveProgress,
    isObjectiveRevealed,
    allScenarioObjectiveIds,
    type ObjectiveProgressLike
} from './objectiveProgress';
import { getScenarioById } from './scenarios';

describe('objectiveProgress', () => {
    const scenario = getScenarioById('sunless-citadel')!;

    it('marks primary complete', () => {
        const progress = createInitialObjectiveProgress();
        const next = applyObjectiveUpdate(progress, scenario, { primaryComplete: true });
        expect(next.primaryComplete).toBe(true);
        expect(next.revealedObjectiveIds).toContain(scenario.primaryObjective.id);
        expect(pendingOutcome(next)).toBe('success');
    });

    it('ignores unknown subquest ids', () => {
        const progress = createInitialObjectiveProgress();
        const next = applyObjectiveUpdate(progress, scenario, { subquestComplete: 'bogus' });
        expect(next.subquestsComplete).toEqual([]);
    });

    it('records valid subquest completion', () => {
        const progress = createInitialObjectiveProgress();
        const next = applyObjectiveUpdate(progress, scenario, {
            subquestComplete: 'belaks-journal'
        });
        expect(next.subquestsComplete).toContain('belaks-journal');
        expect(next.revealedObjectiveIds).toContain('belaks-journal');
    });

    it('marks failure with valid condition id', () => {
        const progress = createInitialObjectiveProgress();
        const next = applyObjectiveUpdate(progress, scenario, {
            scenarioFailed: true,
            failureConditionId: 'tpk'
        });
        expect(next.outcome).toBe('failure');
        expect(isScenarioComplete(next)).toBe(true);
        expect(pendingOutcome(next)).toBe('failure');
    });

    it('ignores failure without valid condition id', () => {
        const progress = createInitialObjectiveProgress();
        const next = applyObjectiveUpdate(progress, scenario, {
            scenarioFailed: true,
            failureConditionId: 'invalid'
        });
        expect(next.outcome).toBeUndefined();
    });

    it('reveals valid primary objective id', () => {
        const progress = createInitialObjectiveProgress();
        const next = applyObjectiveUpdate(progress, scenario, {
            objectiveReveal: scenario.primaryObjective.id
        });
        expect(isObjectiveRevealed(next, scenario.primaryObjective.id)).toBe(true);
    });

    it('reveals valid subquest id', () => {
        const progress = createInitialObjectiveProgress();
        const next = applyObjectiveUpdate(progress, scenario, {
            objectiveReveal: 'belaks-journal'
        });
        expect(isObjectiveRevealed(next, 'belaks-journal')).toBe(true);
    });

    it('ignores unknown reveal id', () => {
        const progress = createInitialObjectiveProgress();
        const next = applyObjectiveUpdate(progress, scenario, {
            objectiveReveal: 'bogus'
        });
        expect(next.revealedObjectiveIds).toEqual([]);
    });

    it('dedupes reveal ids', () => {
        let progress = createInitialObjectiveProgress();
        progress = applyObjectiveUpdate(progress, scenario, {
            objectiveReveal: 'belaks-journal'
        });
        progress = applyObjectiveUpdate(progress, scenario, {
            objectiveReveal: 'belaks-journal'
        });
        expect(
            progress.revealedObjectiveIds.filter((id) => id === 'belaks-journal')
        ).toHaveLength(1);
    });

    it('migrates legacy saves without revealedObjectiveIds', () => {
        const legacy: ObjectiveProgressLike = {
            primaryComplete: false,
            subquestsComplete: []
        };
        const migrated = migrateRevealedObjectives(legacy, scenario);
        expect(migrated.revealedObjectiveIds).toEqual(allScenarioObjectiveIds(scenario));
    });

    it('normalizeObjectiveProgress tolerates missing revealedObjectiveIds', () => {
        const legacy: ObjectiveProgressLike = {
            primaryComplete: false,
            subquestsComplete: []
        };
        const normalized = normalizeObjectiveProgress(legacy, scenario);
        expect(normalized.revealedObjectiveIds).toEqual(allScenarioObjectiveIds(scenario));
    });

    it('normalizeObjectiveProgress keeps empty reveals for new games', () => {
        const fresh = createInitialObjectiveProgress();
        const normalized = normalizeObjectiveProgress(fresh, scenario);
        expect(normalized.revealedObjectiveIds).toEqual([]);
    });

    it('reveals multiple predefined objective ids', () => {
        const progress = createInitialObjectiveProgress();
        const next = applyObjectiveUpdate(progress, scenario, {
            objectiveRevealIds: ['belaks-journal', scenario.primaryObjective.id]
        });
        expect(next.revealedObjectiveIds).toContain('belaks-journal');
        expect(next.revealedObjectiveIds).toContain(scenario.primaryObjective.id);
    });

    it('adds custom objectives and reveals them', () => {
        const progress = createInitialObjectiveProgress();
        const next = applyObjectiveUpdate(progress, scenario, {
            customObjectivesAdd: [
                {
                    id: 'avoid-traps',
                    title: 'Avoid deadly traps',
                    description: 'Navigate treacherous tunnels and avoid deadly traps'
                }
            ]
        });
        expect(next.customObjectives).toHaveLength(1);
        expect(next.revealedObjectiveIds).toContain('avoid-traps');
    });

    it('formatObjectivesKnownToPartyForPrompt omits hidden objectives', () => {
        const progress = applyObjectiveUpdate(createInitialObjectiveProgress(), scenario, {
            objectiveReveal: 'belaks-journal',
            subquestComplete: 'belaks-journal'
        });
        const known = formatObjectivesKnownToPartyForPrompt(scenario, progress);
        expect(known).toContain('belaks-journal');
        expect(known).not.toContain('Rescue the captives');
        expect(known).not.toContain('[HIDDEN FROM PLAYERS]');
        const full = formatObjectivesForPrompt(scenario, progress);
        expect(full).toContain('[HIDDEN FROM PLAYERS]');
        expect(full).toContain('Rescue the captives');
    });

    it('formatObjectivesKnownToPartyForPrompt reports none when nothing revealed', () => {
        const known = formatObjectivesKnownToPartyForPrompt(
            scenario,
            createInitialObjectiveProgress()
        );
        expect(known).toContain('not discovered any scenario objectives');
    });
});

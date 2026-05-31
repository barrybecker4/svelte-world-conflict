import { describe, expect, it } from 'vitest';
import {
    findMentionedScenarioObjectiveIds,
    mergeOocObjectiveUpdateIntoDiff,
    narrativeConfirmsObjectiveTrackerUpdate,
    playerTurnsAskAboutObjectives,
    scenarioObjectiveMentioned
} from './oocObjectiveSync';
import type { GameRecord, Scenario } from '../types';
import { createStarterSheet } from '../lifecycle/phases';

const scenario: Scenario = {
    id: 'sunless-citadel',
    title: 'The Sunless Citadel',
    systemPromptIntro: '',
    openingNarration: '',
    suggestedClasses: [],
    primaryObjective: {
        id: 'recover-sapling',
        title: 'Recover the stolen sapling',
        description: 'Secure the enchanted sapling and escape.'
    },
    subquestObjectives: [
        {
            id: 'defeat-belak',
            title: 'Defeat the corrupted druid',
            description: 'Confront and defeat Belak the Outcast.'
        }
    ],
    failureConditions: [],
    outcomes: { success: '', failure: '' }
};

function minimalGame(): GameRecord {
    return {
        gameId: 'ooc-obj',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: { '0': createStarterSheet(0, 'Bar', 'Fighter') },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            objectiveProgress: {
                primaryComplete: false,
                subquestsComplete: [],
                revealedObjectiveIds: []
            }
        }
    };
}

describe('oocObjectiveSync', () => {
    it('detects objective-related OOC player turns', () => {
        expect(playerTurnsAskAboutObjectives('[Bar / ooc] should we have an objective for defeating belak?')).toBe(
            true
        );
        expect(playerTurnsAskAboutObjectives('[Bar / ooc] yes, add it')).toBe(true);
        expect(playerTurnsAskAboutObjectives('[Bar / ooc] what is my AC?')).toBe(false);
    });

    it('matches defeat-belak and recover-sapling from text', () => {
        expect(
            scenarioObjectiveMentioned('objective for defeating belak', scenario.subquestObjectives[0]!)
        ).toBe(true);
        expect(
            scenarioObjectiveMentioned('Recover the Enchanted Sapling', scenario.primaryObjective, [
                'recover-sapling',
                'defeat-belak'
            ])
        ).toBe(true);
        expect(findMentionedScenarioObjectiveIds(scenario, 'defeating belak and the enchanted sapling')).toEqual(
            ['recover-sapling', 'defeat-belak']
        );
    });

    it('detects narrative tracker confirmation', () => {
        expect(
            narrativeConfirmsObjectiveTrackerUpdate(
                'The objective "Defeat Belak the Outcast" has been added to the tracker.'
            )
        ).toBe(true);
    });

    it('merges scenario objective reveals on OOC beats when bookkeeping omitted them', () => {
        const game = minimalGame();
        const playerTurns = '[Bar / ooc] yes, add it';
        const narrative =
            'The objective "Defeat Belak the Outcast" has been added to the tracker. The primary objective was already recover the enchanted sapling.';
        const { diff, mergedIds } = mergeOocObjectiveUpdateIntoDiff(
            { deltas: [], events: [] },
            game,
            narrative,
            playerTurns,
            true
        );
        expect(mergedIds).toContain('defeat-belak');
        expect(mergedIds).toContain('recover-sapling');
        expect(diff.objectiveUpdate?.objectiveRevealIds).toContain('defeat-belak');
        expect(diff.objectiveUpdate?.objectiveRevealIds).toContain('recover-sapling');
    });

    it('does not merge on non-OOC beats', () => {
        const game = minimalGame();
        const { mergedIds } = mergeOocObjectiveUpdateIntoDiff(
            { deltas: [], events: [] },
            game,
            'Belak attacks!',
            '[Bar / action] I swing my sword at Belak',
            false
        );
        expect(mergedIds).toEqual([]);
    });
});

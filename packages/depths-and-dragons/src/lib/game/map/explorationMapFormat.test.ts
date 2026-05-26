import { describe, expect, it } from 'vitest';
import type { GameRecord } from '../types';
import { ensureCampaignLevelsState, switchActiveLevel } from '../level/levelState';
import { matchLevelTransitionFromPlayerText } from './explorationMapFormat';

const sunlessScenario = {
    id: 'sunless-citadel',
    useBlueprintLevels: true,
    startingLevelId: 'ravine_approach'
} as import('../types').Scenario;

function townShrineGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'transition-format-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'Bar', color: '#f00' }],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 'sheet-0',
                    ownerSlot: 0,
                    name: 'Bar',
                    class: 'Fighter',
                    race: 'Human',
                    gender: 'Male',
                    level: 1,
                    hp: { current: 10, max: 10 },
                    ac: 16,
                    abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
                    savingThrows: [],
                    skills: [],
                    inventory: [],
                    spells: [],
                    spellSlots: { byLevel: {} },
                    languages: ['Common'],
                    features: [],
                    conditions: [],
                    xp: 0,
                    gold: 10,
                    notes: ''
                }
            },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            party: { groups: [{ threadId: 'main', memberSlots: [0] }] }
        }
    };
    ensureCampaignLevelsState(game, sunlessScenario, [0]);
    switchActiveLevel(game, sunlessScenario, 'town_oakhurst', [0], 'shrine');
    return game;
}

describe('matchLevelTransitionFromPlayerText', () => {
    it('matches exit transition button text from shrine to ravine', () => {
        const game = townShrineGame();
        const match = matchLevelTransitionFromPlayerText(
            game,
            'shrine',
            'take road to the ravine'
        );
        expect(match?.toLevelId).toBe('ravine_approach');
        expect(match?.toRoomId).toBe('old-road');
    });
});

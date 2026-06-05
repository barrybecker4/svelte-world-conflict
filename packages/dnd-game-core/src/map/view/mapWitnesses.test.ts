import { describe, expect, it } from 'vitest';
import { createExplorationMap } from '../explorationMap';
import { anchorLocationForWitnesses } from './mapWitnesses';
import { validateAndResolveMovement } from '../../turn/applyPlayerBeatPlan';
import { ensureCampaignLevelsState } from '../../level/levelState';
import type { GameRecord } from '../../types';
import { createUnifiedPartyLayout } from '../../party/partyLayout';

const sunlessScenario = {
    id: 'sunless-citadel',
    useBlueprintLevels: true,
    startingLevelId: 'ravine_approach'
} as import('../types').Scenario;

function twoPcRavineGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'witness-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [
            { slotIndex: 0, name: 'Barry', color: '#f00' },
            { slotIndex: 1, name: 'Withers', color: '#0f0' }
        ],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 'sheet-0',
                    ownerSlot: 0,
                    name: 'Barry',
                    class: 'Fighter',
                    race: 'Human',
                    gender: 'Male',
                    level: 1,
                    hp: { current: 10, max: 10 },
                    ac: 14,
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
                    gold: 0,
                    notes: ''
                },
                '1': {
                    id: 'sheet-1',
                    ownerSlot: 1,
                    name: 'Withers',
                    class: 'Wizard',
                    race: 'Human',
                    gender: 'Male',
                    level: 1,
                    hp: { current: 8, max: 8 },
                    ac: 12,
                    abilities: { STR: 8, DEX: 10, CON: 10, INT: 14, WIS: 10, CHA: 10 },
                    savingThrows: [],
                    skills: [],
                    inventory: [],
                    spells: [],
                    spellSlots: { byLevel: {} },
                    languages: ['Common'],
                    features: [],
                    conditions: [],
                    xp: 0,
                    gold: 0,
                    notes: ''
                }
            },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            party: createUnifiedPartyLayout([0, 1])
        }
    };
    ensureCampaignLevelsState(game, sunlessScenario, [0, 1], 'a');
    game.dnd.explorationMap!.positions['0'] = 'ravine-stairs';
    game.dnd.explorationMap!.positions['1'] = 'ravine-stairs';
    return game;
}

describe('mapWitnesses', () => {
    it('anchorLocationForWitnesses picks the room with the most witnesses', () => {
        const map = createExplorationMap([0, 1], { id: 'a', label: 'A', x: 0, y: 0 })!;
        map.positions['0'] = 'a';
        map.positions['1'] = 'a';
        expect(anchorLocationForWitnesses(map, [0, 1])).toBe('a');
    });

    it('movement.slots scopes movers in a split party beat plan', () => {
        const game = twoPcRavineGame();
        const { resolution } = validateAndResolveMovement(
            game,
            {
                movement: { steps: ['e'], slots: ['0'] },
                rolls: [],
                partyLayout: {
                    split: {
                        groups: [
                            { sheetIds: ['0'], actionText: 'Barry goes east' },
                            { sheetIds: ['1'], actionText: 'Withers studies the tome' }
                        ]
                    }
                }
            },
            [0, 1],
            [
                {
                    id: 'msg-1',
                    t: Date.now(),
                    authorSlot: 0,
                    kind: 'action',
                    text: 'Barry goes east',
                    threadId: 'main'
                }
            ]
        );
        expect(resolution.status).toBe('accepted');
        if (resolution.status === 'accepted') {
            expect(resolution.movingSlots).toEqual([0]);
            expect(resolution.toRoomId).toBe('twisted-grove');
        }
    });
});

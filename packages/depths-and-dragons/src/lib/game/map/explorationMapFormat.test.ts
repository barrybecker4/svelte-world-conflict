import { describe, expect, it } from 'vitest';
import type { GameRecord } from '../types';
import {
    ensureCampaignLevelsState,
    ensureLevelGenerated,
    projectActiveBlueprintMap
} from '../level/levelState';
import { hintForBlockedDirectionFromRoom, listRoomExitsForRoom } from './explorationMapFormat';
import { resolvePlayerMovement } from '../level/resolvePlayerMovement';

function forgeGameAt(roomId: string): GameRecord {
    const game: GameRecord = {
        gameId: 'exit-hint-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'Bar', color: '#f00' }],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'forge-of-fury',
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
    const scenario = {
        id: 'forge-of-fury',
        useBlueprintLevels: true,
        startingLevelId: 'stone_tooth_pass'
    } as import('../types').Scenario;
    ensureCampaignLevelsState(game, scenario, [0]);
    ensureLevelGenerated(game, scenario, 'forge_l1', [0]);
    game.dnd.campaignLevels!.activeLevelId = 'forge_l1';
    projectActiveBlueprintMap(game, [0], { '0': roomId });
    return game;
}

describe('explorationMapFormat exits', () => {
    it('has south to orc-war-camp but no east exit from frost-arch', () => {
        const game = forgeGameAt('frost-arch');
        const exits = listRoomExitsForRoom(game, 'frost-arch').filter((e) => !e.blocked);
        expect(exits.find((e) => e.direction === 's')?.roomId).toBe('orc-war-camp');
        expect(exits.find((e) => e.direction === 'e')).toBeUndefined();
    });

    it('hints south before east when blocked at frost-arch', () => {
        const game = forgeGameAt('frost-arch');
        const hint = hintForBlockedDirectionFromRoom(game, 'frost-arch', 'e');
        expect(hint).toMatch(/south/i);
        expect(hint).toMatch(/Orc War Camp/i);
        expect(hint).toMatch(/east/i);
    });

    it('rejects east from frost-arch with routing hint', () => {
        const game = forgeGameAt('frost-arch');
        const result = resolvePlayerMovement({
            game,
            playerMessages: [
                {
                    id: '1',
                    t: 1,
                    authorSlot: 0,
                    kind: 'action',
                    text: 'go east',
                    threadId: 'main'
                }
            ],
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
        expect(result.status).toBe('rejected');
        if (result.status === 'rejected') {
            expect(result.message).toMatch(/south/i);
            expect(result.message).toMatch(/Orc War Camp/i);
        }
    });
});

import { describe, expect, it } from 'vitest';
import type { GameRecord } from '../types';
import {
    ensureCampaignLevelsState,
    ensureLevelGenerated,
    projectActiveBlueprintMap
} from './levelState';
import { applyBookkeepingDiff } from '../sheet/sheetUpdates';
import { resolvePlayerMovement } from './resolvePlayerMovement';
import { routeHintBetweenRooms } from './blueprintRouteHint';

function forgeGameAt(roomId: string, levelId: string): GameRecord {
    const game: GameRecord = {
        gameId: 'route-hint-test',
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
    if (levelId !== 'stone_tooth_pass') {
        ensureLevelGenerated(game, scenario, levelId, [0]);
    }
    game.dnd.campaignLevels!.activeLevelId = levelId;
    projectActiveBlueprintMap(game, [0], { '0': roomId });
    return game;
}

describe('blueprintRouteHint', () => {
    it('routes from frost-stairs to chieftain-hall through the hold', () => {
        const game = forgeGameAt('frost-stairs', 'stone_tooth_pass');
        const hint = routeHintBetweenRooms(game, 'frost-stairs', 'chieftain-hall');
        expect(hint).toMatch(/descend/i);
        expect(hint).toMatch(/Orc War Camp/i);
        expect(hint).toMatch(/east/i);
        expect(hint).toMatch(/Chieftain/i);
    });

    it('accepts first step descend when going east toward chieftain hall from frost-stairs', () => {
        const game = forgeGameAt('frost-stairs', 'stone_tooth_pass');
        const result = resolvePlayerMovement({
            game,
            playerMessages: [
                {
                    id: '1',
                    t: 1,
                    authorSlot: 0,
                    kind: 'action',
                    text: 'go east toward chieftain Hall',
                    threadId: 'main'
                }
            ],
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
        applyBookkeepingDiff(
            game,
            { deltas: [], events: [] },
            Date.now(),
            'main',
            {
                validatedMovement: result,
                playerTurns: '[Bar / action] go east toward chieftain Hall'
            }
        );
        expect(result.status).toBe('accepted');
        if (result.status === 'accepted') {
            expect(result.toRoomId).toBe('frost-arch');
            expect(result.mapUpdate.levelTransition?.toLevelId).toBe('forge_l1');
        }
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('forge_l1');
    });
});

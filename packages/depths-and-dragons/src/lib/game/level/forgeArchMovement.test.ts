import { describe, expect, it } from 'vitest';
import type { ChatMessage, GameRecord } from '../types';
import { parseBookkeepingDiff } from '../bookkeeping/bookkeeping';
import { applyBookkeepingDiff } from '../sheet/sheetUpdates';
import { applyBlueprintMapUpdate } from './applyBlueprintMapUpdate';
import { ensureCampaignLevelsState } from './levelState';
import { resolvePlayerMovement } from './resolvePlayerMovement';

function forgeGameAt(roomId: string): GameRecord {
    const game: GameRecord = {
        gameId: 'forge-arch-test',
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
    game.dnd.explorationMap!.positions['0'] = roomId;
    return game;
}

function actionMessage(text: string): ChatMessage {
    return {
        id: `msg-${text}`,
        t: Date.now(),
        authorSlot: 0,
        kind: 'action',
        text,
        threadId: 'main'
    };
}

function applyMove(game: GameRecord, text: string) {
    const validatedMovement = resolvePlayerMovement({
        game,
        playerMessages: [actionMessage(text)],
        witnessingSlots: [0],
        sheets: game.dnd.sheets
    });
    applyBookkeepingDiff(
        game,
        { deltas: [], events: [] },
        Date.now(),
        'main',
        { narrative: 'GM prose', playerTurns: `[Bar / action] ${text}`, validatedMovement }
    );
    return validatedMovement;
}

describe('forge glacier arch movement', () => {
    it('moves south through arch into citadel from glacier-arch', () => {
        const game = forgeGameAt('glacier-arch');
        const result = applyMove(game, 'go through the arch into the citadel');
        expect(result.status).toBe('accepted');
        if (result.status === 'accepted') {
            expect(result.toRoomId).toBe('frost-stairs');
            expect(result.mapUpdate.levelTransition).toBeUndefined();
        }
        expect(game.dnd.explorationMap?.positions['0']).toBe('frost-stairs');
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('stone_tooth_pass');
    });

    it('steps to frost-stairs before descending from glacier-arch', () => {
        const game = forgeGameAt('glacier-arch');
        const result = applyMove(game, 'descend the staircase');
        expect(result.status).toBe('accepted');
        if (result.status === 'accepted') {
            expect(result.toRoomId).toBe('frost-stairs');
            expect(result.mapUpdate.levelTransition).toBeUndefined();
        }
        expect(game.dnd.explorationMap?.positions['0']).toBe('frost-stairs');
    });

    it('descends stairs from frost-stairs into glacier hold', () => {
        const game = forgeGameAt('frost-stairs');
        const result = applyMove(game, 'descend the staircase');
        expect(result.status).toBe('accepted');
        if (result.status === 'accepted') {
            expect(result.toRoomId).toBe('frost-arch');
            expect(result.mapUpdate.levelTransition?.toLevelId).toBe('forge_l1');
        }
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('forge_l1');
        expect(game.dnd.explorationMap?.positions['0']).toBe('frost-arch');
    });

    it('arch then descend updates map through both rooms', () => {
        const game = forgeGameAt('glacier-arch');
        applyMove(game, 'go through the arch into the citadel');
        applyMove(game, 'descend the staircase');
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('forge_l1');
        expect(game.dnd.explorationMap?.positions['0']).toBe('frost-arch');
    });

    it('applies citadel entry when bookkeeping move lacks level transition', () => {
        const game = forgeGameAt('frost-stairs');
        applyBlueprintMapUpdate(
            game,
            {
                move: [{ slot: '0', locationId: 'frost-arch' }],
                reveal: [{ roomId: 'frost-arch' }]
            },
            ['0']
        );
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('forge_l1');
        expect(game.dnd.explorationMap?.positions['0']).toBe('frost-arch');
    });

    it('bookkeeping switches to glacier hold when validation is none but player descends', () => {
        const game = forgeGameAt('frost-stairs');
        const diff = parseBookkeepingDiff({ deltas: [], events: [] });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main', {
            narrative: 'You descend the worn stairs into the citadel below.',
            playerTurns: '[Barry] descend the staircase',
            validatedMovement: { status: 'none' }
        });
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('forge_l1');
        expect(game.dnd.explorationMap?.positions['0']).toBe('frost-arch');
        expect(game.dnd.explorationMap?.locations['glacier-arch']).toBeUndefined();
    });
});

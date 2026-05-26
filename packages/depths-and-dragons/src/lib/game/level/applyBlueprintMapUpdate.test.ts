import { describe, expect, it } from 'vitest';
import type { ChatMessage, GameRecord } from '../types';
import { applyBookkeepingDiff } from '../sheet/sheetUpdates';
import { applyBlueprintMapUpdate } from './applyBlueprintMapUpdate';
import { ensureCampaignLevelsState, ensureLevelGenerated } from './levelState';
import { resolvePlayerMovement } from './resolvePlayerMovement';
import { buildMapViewForSlot, prepareExplorationMapForRender, visibleConnectionsForSlot } from '../map/explorationMap';

function citadelEntryGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'test-citadel-move',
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
            chatTail: []
        }
    };
    const scenario = {
        id: 'sunless-citadel',
        useBlueprintLevels: true,
        startingLevelId: 'citadel_l1'
    } as import('../types').Scenario;
    ensureCampaignLevelsState(game, scenario, [0], 'a');
    const levels = game.dnd.campaignLevels!;
    levels.activeLevelId = 'citadel_l1';
    game.dnd.explorationMap!.positions['0'] = 'entry-chamber';
    game.dnd.explorationMap!.blueprintLevelId = 'citadel_l1';
    return game;
}

describe('applyBlueprintMapUpdate', () => {
    it('reveals kobold-lair and connecting corridor when moving east from entry', () => {
        const game = citadelEntryGame();
        applyBlueprintMapUpdate(
            game,
            {
                reveal: [{ roomId: 'kobold-lair' }, { roomId: 'entry-chamber' }],
                move: [{ slot: '0', locationId: 'kobold-lair' }]
            },
            ['0']
        );

        expect(game.dnd.explorationMap?.positions['0']).toBe('kobold-lair');
        expect(game.dnd.explorationMap?.exploredBySlot['0']).toContain('kobold-lair');
        expect(game.dnd.explorationMap?.exploredBySlot['0']).toContain('entry-chamber');

        prepareExplorationMapForRender(game.dnd.explorationMap!);
        const view = buildMapViewForSlot(game.dnd.explorationMap!, 0, game.dnd.sheets, game.players);
        expect(view.locations.some((l) => l.id === 'kobold-lair')).toBe(true);
        expect(view.playerTilePositions.some((p) => p.slot === 0)).toBe(true);
        const visibleConns = visibleConnectionsForSlot(game.dnd.explorationMap!, 0);
        expect(
            visibleConns.some(
                (c) =>
                    (c.from === 'entry-chamber' && c.to === 'kobold-lair') ||
                    (c.from === 'kobold-lair' && c.to === 'entry-chamber')
            )
        ).toBe(true);
    });

    it('reveals ravine rooms after ascending from citadel and moving west', () => {
        const game = citadelEntryGame();
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'citadel_l1'
        } as import('../types').Scenario;
        ensureLevelGenerated(game, scenario, 'ravine_approach', [0], undefined, 'a');
        applyBlueprintMapUpdate(
            game,
            {
                levelTransition: {
                    fromRoomId: 'entry-chamber',
                    toLevelId: 'ravine_approach',
                    toRoomId: 'ravine-stairs'
                },
                reveal: [{ roomId: 'ravine-stairs' }],
                move: [{ slot: '0', locationId: 'ravine-stairs' }]
            },
            ['0']
        );
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('ravine_approach');
        expect(game.dnd.explorationMap?.positions['0']).toBe('ravine-stairs');

        applyBookkeepingDiff(
            game,
            { deltas: [], events: [] },
            Date.now(),
            'thread-1',
            {
                narrative: 'You walk north toward the collapsed courtyard.',
                playerTurns: '[Barry] go north',
                validatedMovement: resolvePlayerMovement({
                    game,
                    playerMessages: [
                        {
                            id: 'north',
                            t: Date.now(),
                            authorSlot: 0,
                            kind: 'action',
                            text: 'go north',
                            threadId: 'thread-1'
                        } satisfies ChatMessage
                    ],
                    witnessingSlots: [0],
                    sheets: game.dnd.sheets
                })
            }
        );

        expect(game.dnd.explorationMap?.positions['0']).toBe('collapsed-courtyard');
        expect(game.dnd.explorationMap?.exploredBySlot['0']).toContain('collapsed-courtyard');
    });
});

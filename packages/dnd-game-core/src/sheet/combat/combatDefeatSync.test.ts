import { describe, expect, it } from 'vitest';
import type { GameRecord } from '../../types';
import { ensureCampaignLevelsState } from '../../level/levelState';
import { ensurePartyLayout } from '../../party/partyMigration';
import type { PlayerBeatPlan } from '../../turn/plan/playerBeatPlan';
import type { ResolvedRoll } from '../../dice/resolveRolls';
import {
    inferDefeatedEntitiesFromCombatRolls,
    inferPartialRoomDefeatsFromBookkeeping,
    mergeCombatDefeatsIntoBookkeepingDiff,
    normalizeBeatPlanDefeatedEntities
} from './combatDefeatSync';
import {
    applyXpAndLevelUps,
    captureAwardSnapshot,
    computeAutoXpAwards
} from '../progression/autoXpAward';
import { applyBookkeepingDiff } from '../../bookkeeping/apply/applyBookkeepingDiff';

function twoPcGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'combat-defeat-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [
            { slotIndex: 0, name: 'Bar', color: '#f00' },
            { slotIndex: 1, name: 'Fifi', color: '#0f0' }
        ],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 's0',
                    ownerSlot: 0,
                    name: 'Bar',
                    class: 'Cleric',
                    race: 'Dwarf',
                    gender: 'Male',
                    level: 1,
                    hp: { current: 9, max: 9 },
                    ac: 15,
                    abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 14, CHA: 10 },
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
                },
                '1': {
                    id: 's1',
                    ownerSlot: 1,
                    name: 'Fifi',
                    class: 'Wizard',
                    race: 'Human',
                    gender: 'Female',
                    level: 1,
                    hp: { current: 6, max: 6 },
                    ac: 12,
                    abilities: { STR: 8, DEX: 14, CON: 10, INT: 16, WIS: 10, CHA: 10 },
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
            xpAwardedKeys: []
        }
    };
    const scenario = {
        id: 'sunless-citadel',
        useBlueprintLevels: true,
        startingLevelId: 'citadel_l1'
    } as import('../types').Scenario;
    ensureCampaignLevelsState(game, scenario, [0, 1]);
    ensurePartyLayout(game.dnd);
    return game;
}

describe('combatDefeatSync', () => {
    it('normalizes beat plan defeated entity ids', () => {
        const game = twoPcGame();
        const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        const monsterId = 'giant-skeleton';
        levelState.blueprint.entities.push({
            id: monsterId,
            kind: 'monster',
            roomId: levelState.blueprint.rooms[0]!.id,
            label: 'Giant Skeleton',
            count: 1,
            entityId: 'skeleton'
        });

        expect(
            normalizeBeatPlanDefeatedEntities(game, [monsterId, 'bogus-id'])
        ).toEqual([monsterId]);
    });

    it('infers defeat from a PC hit alone when one monster is in the room', () => {
        const game = twoPcGame();
        const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        const roomId = levelState.blueprint.rooms[0]!.id;
        const monsterId = 'giant-skeleton';
        levelState.blueprint.entities.push({
            id: monsterId,
            kind: 'monster',
            roomId,
            label: 'Giant Skeleton',
            count: 1,
            entityId: 'skeleton'
        });
        levelState.revealState.entityStates[monsterId] = 'active';
        game.dnd.explorationMap!.positions['0'] = roomId;

        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [{ id: 'a1', label: 'Bar attacks', kind: 'attack', sheetId: '0', vsAc: 13 }]
        };
        const resolvedRolls: ResolvedRoll[] = [
            { id: 'a1', label: 'Bar attacks', kind: 'attack', natural: 15, modifier: 3, total: 18, hit: true }
        ];

        expect(
            inferDefeatedEntitiesFromCombatRolls(game, beatPlan, resolvedRolls, [0])
        ).toEqual([monsterId]);
    });

    it('infers defeat from PC hit and damage when one monster is in the room', () => {
        const game = twoPcGame();
        const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        const roomId = levelState.blueprint.rooms[0]!.id;
        const monsterId = 'giant-skeleton';
        levelState.blueprint.entities.push({
            id: monsterId,
            kind: 'monster',
            roomId,
            label: 'Giant Skeleton',
            count: 1,
            entityId: 'skeleton'
        });
        levelState.revealState.entityStates[monsterId] = 'active';
        game.dnd.explorationMap!.positions['0'] = roomId;
        game.dnd.explorationMap!.positions['1'] = roomId;

        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'a1', label: 'Bar attacks', kind: 'attack', sheetId: '0', vsAc: 13 },
                { id: 'd1', label: 'damage', kind: 'damage', expression: '1d8+3', onlyIfRollId: 'a1' }
            ]
        };
        const resolvedRolls: ResolvedRoll[] = [
            { id: 'a1', label: 'Bar attacks', kind: 'attack', natural: 15, modifier: 3, total: 18, hit: true },
            { id: 'd1', label: 'damage', kind: 'damage', modifier: 0, total: 7, expression: '1d8+3' }
        ];

        expect(
            inferDefeatedEntitiesFromCombatRolls(game, beatPlan, resolvedRolls, [0, 1])
        ).toEqual([monsterId]);
    });

    it('awards XP automatically when combat rolls defeat the only monster in the room', () => {
        const game = twoPcGame();
        const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        const roomId = levelState.blueprint.rooms[0]!.id;
        const monsterId = 'giant-skeleton';
        levelState.blueprint.entities.push({
            id: monsterId,
            kind: 'monster',
            roomId,
            label: 'Giant Skeleton',
            count: 1,
            entityId: 'skeleton'
        });
        levelState.revealState.entityStates[monsterId] = 'active';
        game.dnd.explorationMap!.positions['0'] = roomId;
        game.dnd.explorationMap!.positions['1'] = roomId;

        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'a1', label: 'Bar attacks', kind: 'attack', sheetId: '0', vsAc: 13 },
                { id: 'd1', label: 'damage', kind: 'damage', expression: '1d8+3', onlyIfRollId: 'a1' }
            ]
        };
        const resolvedRolls: ResolvedRoll[] = [
            { id: 'a1', label: 'Bar attacks', kind: 'attack', natural: 15, modifier: 3, total: 18, hit: true },
            { id: 'd1', label: 'damage', kind: 'damage', modifier: 0, total: 7, expression: '1d8+3' }
        ];

        const { diff } = mergeCombatDefeatsIntoBookkeepingDiff(
            { deltas: [], events: [] },
            game,
            beatPlan,
            resolvedRolls,
            'main'
        );
        expect(diff.mapUpdate?.entityStates).toEqual([{ entityId: monsterId, state: 'defeated' }]);

        const snapshot = captureAwardSnapshot(game);
        applyBookkeepingDiff(game, diff, Date.now(), 'main');
        const awards = computeAutoXpAwards(game, snapshot, { threadId: 'main', diff });
        applyXpAndLevelUps(game, awards);

        expect(game.dnd.sheets['0']!.xp).toBe(25);
        expect(game.dnd.sheets['1']!.xp).toBe(25);
        expect(levelState.revealState.entityStates[monsterId]).toBe('defeated');
    });

    it('uses beat plan defeatedEntities when bookkeeping omits entityStates', () => {
        const game = twoPcGame();
        const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        const roomId = levelState.blueprint.rooms[0]!.id;
        const monsterId = 'side-crypt-monster-0';
        levelState.blueprint.entities.push({
            id: monsterId,
            kind: 'monster',
            roomId,
            label: 'Skeleton',
            count: 2,
            entityId: 'skeleton'
        });
        levelState.revealState.entityStates[monsterId] = 'active';
        game.dnd.explorationMap!.positions['0'] = roomId;

        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            defeatedEntities: [monsterId]
        };

        const { diff } = mergeCombatDefeatsIntoBookkeepingDiff(
            { deltas: [], events: [] },
            game,
            beatPlan,
            [],
            'main'
        );
        expect(diff.mapUpdate?.entityStates).toEqual([{ entityId: monsterId, state: 'defeated' }]);
    });

    it('infers remaining room monsters when bookkeeping marks one defeat in a multi-monster room', () => {
        const game = twoPcGame();
        const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        const roomId = levelState.blueprint.rooms[0]!.id;
        const snakeId = 'vine-snake';
        const rootId = 'root-creature';
        for (const [id, label] of [
            [snakeId, 'Vine Snake'],
            [rootId, 'Root Creature']
        ] as const) {
            levelState.blueprint.entities.push({
                id,
                kind: 'monster',
                roomId,
                label,
                count: 1,
                entityId: 'beast'
            });
            levelState.revealState.entityStates[id] = 'active';
        }
        game.dnd.explorationMap!.positions['0'] = roomId;

        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'a1', label: 'Bar attacks', kind: 'attack', sheetId: '0', vsAc: 13 },
                { id: 'd1', label: 'damage', kind: 'damage', expression: '1d8+3', onlyIfRollId: 'a1' }
            ]
        };
        const resolvedRolls: ResolvedRoll[] = [
            { id: 'a1', label: 'Bar attacks', kind: 'attack', natural: 15, modifier: 3, total: 18, hit: true },
            { id: 'd1', label: 'damage', kind: 'damage', modifier: 0, total: 7, expression: '1d8+3' }
        ];
        const diff = {
            deltas: [],
            events: [],
            mapUpdate: { entityStates: [{ entityId: snakeId, state: 'defeated' as const }] }
        };

        expect(
            inferPartialRoomDefeatsFromBookkeeping(game, diff, beatPlan, resolvedRolls, [0])
        ).toEqual([snakeId, rootId]);

        const merged = mergeCombatDefeatsIntoBookkeepingDiff(
            diff,
            game,
            beatPlan,
            resolvedRolls,
            'main'
        );
        expect(merged.entityIds.sort()).toEqual([rootId, snakeId].sort());
    });
});

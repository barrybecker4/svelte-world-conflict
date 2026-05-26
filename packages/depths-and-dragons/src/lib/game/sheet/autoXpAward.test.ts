import { describe, expect, it } from 'vitest';
import type { GameRecord } from '../types';
import { ensureCampaignLevelsState } from '../level/levelState';
import { ensurePartyLayout } from '../party/partyMigration';
import {
    applyXpAndLevelUps,
    captureAwardSnapshot,
    computeAutoXpAwards
} from './autoXpAward';
import { applyBookkeepingDiff } from './sheetUpdates';

function makeSheet(slot: number, name: string) {
    return {
        id: `sheet-${slot}`,
        ownerSlot: slot,
        name,
        class: 'Fighter',
        race: 'Human',
        gender: 'Male' as const,
        level: 1,
        hp: { current: 12, max: 12 },
        ac: 16,
        abilities: { STR: 14, DEX: 10, CON: 14, INT: 10, WIS: 10, CHA: 10 },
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
    };
}

function fourPcGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'xp-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [
            { slotIndex: 0, name: 'A', color: '#f00' },
            { slotIndex: 1, name: 'B', color: '#0f0' },
            { slotIndex: 2, name: 'C', color: '#00f' },
            { slotIndex: 3, name: 'D', color: '#ff0' }
        ],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': makeSheet(0, 'Bar'),
                '1': makeSheet(1, 'Aria'),
                '2': makeSheet(2, 'Corin'),
                '3': makeSheet(3, 'Dara')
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
    ensureCampaignLevelsState(game, scenario, [0, 1, 2, 3]);
    ensurePartyLayout(game.dnd);
    return game;
}

describe('autoXpAward', () => {
    it('splits 3 orcs (300 XP) among 4 PCs as 75 each', () => {
        const game = fourPcGame();
        const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        const monsterId = 'test-orc-pack';
        levelState.blueprint.entities.push({
            id: monsterId,
            kind: 'monster',
            roomId: levelState.blueprint.rooms[0]!.id,
            label: 'Orc',
            count: 3,
            entityId: 'orc'
        });
        levelState.revealState.entityStates[monsterId] = 'active';

        const snapshot = captureAwardSnapshot(game);
        applyBookkeepingDiff(
            game,
            { deltas: [], events: [], mapUpdate: { entityStates: [{ entityId: monsterId, state: 'defeated' }] } },
            Date.now(),
            'main'
        );

        const awards = computeAutoXpAwards(game, snapshot, {
            threadId: 'main',
            diff: { deltas: [], events: [], mapUpdate: { entityStates: [{ entityId: monsterId, state: 'defeated' }] } }
        });

        expect(awards).toHaveLength(4);
        for (const award of awards) {
            expect(award.xpAdd).toBe(75);
        }
    });

    it('does not re-award the same monster key', () => {
        const game = fourPcGame();
        const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        const monsterId = 'test-orc-pack-2';
        levelState.blueprint.entities.push({
            id: monsterId,
            kind: 'monster',
            roomId: levelState.blueprint.rooms[0]!.id,
            label: 'Orc',
            count: 1,
            entityId: 'orc'
        });
        levelState.revealState.entityStates[monsterId] = 'defeated';
        game.dnd.xpAwardedKeys = [`monster:${monsterId}`];

        const snapshot = captureAwardSnapshot(game);
        snapshot.entityStates[monsterId] = 'active';

        const awards = computeAutoXpAwards(game, snapshot, {
            threadId: 'main',
            diff: {
                deltas: [],
                events: [],
                mapUpdate: { entityStates: [{ entityId: monsterId, state: 'defeated' }] }
            }
        });

        expect(awards).toHaveLength(0);
    });

    it('per-turn cap prevents jumping from level 1 to 4 in one award', () => {
        const game = fourPcGame();
        const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        const monsterId = 'huge-encounter';
        levelState.blueprint.entities.push({
            id: monsterId,
            kind: 'monster',
            roomId: levelState.blueprint.rooms[0]!.id,
            label: 'Orc Warband',
            count: 10,
            entityId: 'orc'
        });
        levelState.revealState.entityStates[monsterId] = 'defeated';

        const snapshot = captureAwardSnapshot(game);
        snapshot.entityStates[monsterId] = 'active';

        const awards = computeAutoXpAwards(game, snapshot, {
            threadId: 'main',
            diff: {
                deltas: [],
                events: [],
                mapUpdate: { entityStates: [{ entityId: monsterId, state: 'defeated' }] }
            }
        });

        const { levelUps } = applyXpAndLevelUps(game, awards);
        expect(game.dnd.sheets['0']!.xp).toBeLessThanOrEqual(150);
        expect(game.dnd.sheets['0']!.level).toBeLessThanOrEqual(2);
        expect(levelUps.every((l) => l.toLevel <= 2)).toBe(true);
    });

    it('levels up when XP crosses threshold', () => {
        const game = fourPcGame();
        game.dnd.sheets['0']!.xp = 225;
        const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        const monsterId = 'final-orc';
        levelState.blueprint.entities.push({
            id: monsterId,
            kind: 'monster',
            roomId: levelState.blueprint.rooms[0]!.id,
            label: 'Orc',
            count: 3,
            entityId: 'orc'
        });
        levelState.revealState.entityStates[monsterId] = 'defeated';

        const snapshot = captureAwardSnapshot(game);
        snapshot.entityStates[monsterId] = 'active';

        const awards = computeAutoXpAwards(game, snapshot, {
            threadId: 'main',
            diff: {
                deltas: [],
                events: [],
                mapUpdate: { entityStates: [{ entityId: monsterId, state: 'defeated' }] }
            }
        });

        const slot0Award = awards.find((a) => a.sheetId === '0');
        expect(slot0Award?.xpAdd).toBe(75);

        const { levelUps } = applyXpAndLevelUps(game, awards);
        expect(game.dnd.sheets['0']!.xp).toBe(300);
        expect(game.dnd.sheets['0']!.level).toBe(2);
        expect(levelUps.some((l) => l.sheetId === '0' && l.toLevel === 2)).toBe(true);
    });

    it('awards monster XP from combat event text when entityStates are omitted', () => {
        const game = fourPcGame();
        const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        const monsterId = 'goblin-hall-pack';
        const roomId = levelState.blueprint.rooms[0]!.id;
        levelState.blueprint.entities.push({
            id: monsterId,
            kind: 'monster',
            roomId,
            label: 'Goblin',
            count: 2,
            entityId: 'goblin'
        });
        levelState.revealState.entityStates[monsterId] = 'active';
        game.dnd.explorationMap!.positions['0'] = roomId;
        game.dnd.explorationMap!.positions['1'] = roomId;
        game.dnd.explorationMap!.positions['2'] = roomId;
        game.dnd.explorationMap!.positions['3'] = roomId;

        const snapshot = captureAwardSnapshot(game);
        const awards = computeAutoXpAwards(game, snapshot, {
            threadId: 'main',
            diff: {
                deltas: [],
                events: [{ kind: 'combat', text: 'Bar kills the goblins in the hall.', actors: ['Bar'] }]
            }
        });

        expect(awards).toHaveLength(4);
        for (const award of awards) {
            expect(award.xpAdd).toBe(25);
            expect(award.awardKey).toBe(`monster:${monsterId}`);
        }
    });
});

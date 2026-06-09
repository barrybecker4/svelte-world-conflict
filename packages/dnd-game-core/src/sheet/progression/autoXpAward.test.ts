import { describe, expect, it } from 'vitest';
import type { GameRecord, Scenario } from '../../types';
import { ensureCampaignLevelsState } from '../../level/levelState';
import { ensurePartyLayout } from '../../party/partyMigration';
import {
    applyXpAndLevelUps,
    captureAwardSnapshot,
    computeAutoXpAwards
} from './autoXpAward';
import { applyBookkeepingDiff } from '../../bookkeeping/apply/applyBookkeepingDiff';
import { enforceBookkeepingPolicy } from '../../bookkeeping/policy/bookkeepingPolicy';
import type { PlayerBeatPlan } from '../../turn/plan/playerBeatPlan';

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
    } as Scenario;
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

    it('backfills XP for defeated monsters that never received an award key', () => {
        const game = fourPcGame();
        const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        const monsterId = 'side-crypt-monster-0';
        levelState.blueprint.entities.push({
            id: monsterId,
            kind: 'monster',
            roomId: levelState.blueprint.rooms[0]!.id,
            label: 'Skeleton',
            count: 2,
            entityId: 'skeleton'
        });
        levelState.revealState.entityStates[monsterId] = 'defeated';

        const snapshot = captureAwardSnapshot(game);
        snapshot.entityStates[monsterId] = 'defeated';

        const awards = computeAutoXpAwards(game, snapshot, {
            threadId: 'main',
            diff: { deltas: [], events: [] }
        });

        expect(awards).toHaveLength(4);
        for (const award of awards) {
            expect(award.xpAdd).toBe(25);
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

    it('awards full encounter XP without a per-beat cap', () => {
        const game = fourPcGame();
        game.dnd.sheets['0']!.xp = 100;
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

        const slot0Award = awards.find((a) => a.sheetId === '0');
        expect(slot0Award?.xpAdd).toBe(250);

        const { levelUps } = applyXpAndLevelUps(game, awards);
        expect(game.dnd.sheets['0']!.xp).toBe(350);
        expect(game.dnd.sheets['0']!.level).toBe(1);
        expect(levelUps).toHaveLength(1);
        expect(levelUps[0]!.toLevel).toBe(2);
        expect(game.dnd.pendingLevelUps?.['0']?.targetLevel).toBe(2);
    });

    it('awards full monster XP when one below a level threshold', () => {
        const game = fourPcGame();
        game.dnd.sheets['0']!.xp = 299;
        const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        const monsterId = 'lone-zombie';
        levelState.blueprint.entities.push({
            id: monsterId,
            kind: 'monster',
            roomId: levelState.blueprint.rooms[0]!.id,
            label: 'Zombie',
            count: 1,
            entityId: 'zombie'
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
        expect(slot0Award?.xpAdd).toBe(12);

        const { levelUps } = applyXpAndLevelUps(game, awards);
        expect(game.dnd.sheets['0']!.xp).toBe(311);
        expect(game.dnd.sheets['0']!.level).toBe(1);
        expect(game.dnd.pendingLevelUps?.['0']?.targetLevel).toBe(2);
        expect(levelUps.some((l) => l.sheetId === '0' && l.toLevel === 2)).toBe(true);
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
        expect(game.dnd.sheets['0']!.level).toBe(1);
        expect(game.dnd.pendingLevelUps?.['0']?.targetLevel).toBe(2);
        expect(levelUps.some((l) => l.sheetId === '0' && l.toLevel === 2)).toBe(true);
    });

    it('awards XP through OOC policy path when bookkeeping marks missed defeats', () => {
        const game = fourPcGame();
        const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        const snakeId = 'vine-snake';
        const rootId = 'root-creature';
        const roomId = levelState.blueprint.rooms[0]!.id;
        for (const [id, label, entityId] of [
            [snakeId, 'Vine Snake', 'snake'],
            [rootId, 'Root Creature', 'shambling-mound']
        ] as const) {
            levelState.blueprint.entities.push({
                id,
                kind: 'monster',
                roomId,
                label,
                count: 1,
                entityId
            });
            levelState.revealState.entityStates[id] = 'active';
        }

        const rawDiff = {
            deltas: [],
            events: [],
            mapUpdate: {
                entityStates: [
                    { entityId: snakeId, state: 'defeated' as const },
                    { entityId: rootId, state: 'defeated' as const }
                ]
            }
        };
        const beatPlan: PlayerBeatPlan = { movement: { status: 'none' }, rolls: [] };
        const { diff: policyDiff } = enforceBookkeepingPolicy(rawDiff, game, beatPlan, {
            oocOnlyBeat: true
        });

        const snapshot = captureAwardSnapshot(game);
        applyBookkeepingDiff(game, policyDiff, Date.now(), 'main', { oocOnlyBeat: true });
        const awards = computeAutoXpAwards(game, snapshot, { threadId: 'main', diff: policyDiff });
        applyXpAndLevelUps(game, awards);

        expect(game.dnd.sheets['0']!.xp).toBeGreaterThan(0);
        expect(levelState.revealState.entityStates[snakeId]).toBe('defeated');
        expect(levelState.revealState.entityStates[rootId]).toBe('defeated');
    });
});

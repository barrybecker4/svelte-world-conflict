import { describe, expect, it } from 'vitest';
import type { GameRecord, Scenario } from '../../types';
import { ensureCampaignLevelsState } from '../../level/levelState';
import { projectActiveBlueprintMap } from '../../level/levelState';
import type { PlayerBeatPlan } from '../../turn/plan/playerBeatPlan';
import type { ResolvedRoll } from '../../dice/resolveRolls';
import { adjustCountedMonsterDefeatsInDiff } from './combatPresenceSync';
import { mergeCombatDefeatsIntoBookkeepingDiff } from './combatDefeatSync';
import { applyBookkeepingDiff } from '../../bookkeeping/apply/applyBookkeepingDiff';

function gameWithTwoGoblins(): { game: GameRecord; roomId: string; monsterId: string } {
    const game: GameRecord = {
        gameId: 'presence-sync-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'Bar', color: '#f00' }],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 's0',
                    ownerSlot: 0,
                    name: 'Bar',
                    class: 'Fighter',
                    race: 'Human',
                    gender: 'Male',
                    level: 1,
                    hp: { current: 10, max: 10 },
                    ac: 16,
                    abilities: { STR: 16, DEX: 10, CON: 14, INT: 10, WIS: 10, CHA: 10 },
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
    } as Scenario;
    ensureCampaignLevelsState(game, scenario, [0]);
    const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
    const roomId = levelState.blueprint.rooms[0]!.id;
    const monsterId = 'goblin-pair';
    levelState.blueprint.entities.push({
        id: monsterId,
        kind: 'monster',
        roomId,
        label: 'Goblin',
        count: 2,
        entityId: 'goblin'
    });
    levelState.revealState.entityStates[monsterId] = 'active';
    projectActiveBlueprintMap(game, [0], { '0': roomId });
    return { game, roomId, monsterId };
}

describe('combatPresenceSync', () => {
    it('converts defeated state on a count>1 group into present with reduced count', () => {
        const { game, roomId, monsterId } = gameWithTwoGoblins();
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'a1', label: 'attack', kind: 'attack', sheetId: '0', vsAc: 13 },
                { id: 'd1', label: 'damage', kind: 'damage', expression: '1d8', onlyIfRollId: 'a1' }
            ]
        };
        const resolvedRolls: ResolvedRoll[] = [
            { id: 'a1', label: 'attack', kind: 'attack', natural: 18, modifier: 3, total: 21, hit: true },
            { id: 'd1', label: 'damage', kind: 'damage', modifier: 0, total: 6, expression: '1d8' }
        ];

        const diff = adjustCountedMonsterDefeatsInDiff(
            game,
            {
                deltas: [],
                events: [],
                mapUpdate: { entityStates: [{ entityId: monsterId, state: 'defeated' }] }
            },
            beatPlan,
            resolvedRolls
        );

        expect(diff.mapUpdate?.entityStates).toBeUndefined();
        expect(diff.mapUpdate?.present).toEqual([
            { entityId: 'goblin', label: 'Goblin', locationId: roomId, count: 1 }
        ]);
    });

    it('mergeCombatDefeats decrements presence when one of two goblins is killed', () => {
        const { game, roomId, monsterId } = gameWithTwoGoblins();
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'a1', label: 'attack', kind: 'attack', sheetId: '0', vsAc: 13 },
                { id: 'd1', label: 'damage', kind: 'damage', expression: '1d8', onlyIfRollId: 'a1' }
            ]
        };
        const resolvedRolls: ResolvedRoll[] = [
            { id: 'a1', label: 'attack', kind: 'attack', natural: 15, modifier: 3, total: 18, hit: true },
            { id: 'd1', label: 'damage', kind: 'damage', modifier: 0, total: 5, expression: '1d8' }
        ];

        const { diff } = mergeCombatDefeatsIntoBookkeepingDiff(
            { deltas: [], events: [] },
            game,
            beatPlan,
            resolvedRolls,
            'main'
        );

        expect(diff.mapUpdate?.entityStates).toBeUndefined();
        expect(diff.mapUpdate?.present).toEqual([
            { entityId: 'goblin', label: 'Goblin', locationId: roomId, count: 1 }
        ]);

        applyBookkeepingDiff(game, diff, Date.now(), 'main', { beatPlan });
        expect(game.dnd.explorationMap?.presences?.[roomId]).toEqual([
            { entityId: 'goblin', label: 'Goblin', count: 1 }
        ]);
        expect(
            game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!.revealState.entityStates[
                monsterId
            ]
        ).toBe('active');
    });

    it('keeps full defeat when beat plan explicitly lists the group id', () => {
        const { game, monsterId } = gameWithTwoGoblins();
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            defeatedEntities: [monsterId]
        };

        const diff = adjustCountedMonsterDefeatsInDiff(
            game,
            {
                deltas: [],
                events: [],
                mapUpdate: { entityStates: [{ entityId: monsterId, state: 'defeated' }] }
            },
            beatPlan,
            []
        );

        expect(diff.mapUpdate?.entityStates).toEqual([{ entityId: monsterId, state: 'defeated' }]);
        expect(diff.mapUpdate?.present).toBeUndefined();
    });

    it('reduces presence when beat plan lists a count>1 group but only one damage roll hits', () => {
        const { game, roomId, monsterId } = gameWithTwoGoblins();
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'a1', label: 'attack', kind: 'attack', sheetId: '0', vsAc: 13 },
                { id: 'd1', label: 'damage', kind: 'damage', expression: '1d8', onlyIfRollId: 'a1' }
            ],
            defeatedEntities: [monsterId]
        };
        const resolvedRolls: ResolvedRoll[] = [
            { id: 'a1', label: 'attack', kind: 'attack', natural: 18, modifier: 3, total: 21, hit: true },
            { id: 'd1', label: 'damage', kind: 'damage', modifier: 0, total: 6, expression: '1d8' }
        ];

        const { diff, entityIds } = mergeCombatDefeatsIntoBookkeepingDiff(
            { deltas: [], events: [] },
            game,
            beatPlan,
            resolvedRolls,
            'main'
        );

        expect(entityIds).toEqual([monsterId]);
        expect(diff.mapUpdate?.entityStates).toBeUndefined();
        expect(diff.mapUpdate?.present).toEqual([
            { entityId: 'goblin', label: 'Goblin', locationId: roomId, count: 1 }
        ]);
    });
});

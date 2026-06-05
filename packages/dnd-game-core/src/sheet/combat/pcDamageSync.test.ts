import { describe, it, expect } from 'vitest';
import {
    applyPcDamageFromResolvedRolls,
    captureHpAtTurnStart,
    mergePcDamageIntoBookkeepingDiff
} from './pcDamageSync';
import type { GameRecord } from '../../types';
import type { PlayerBeatPlan } from '../../turn/plan/playerBeatPlan';
import type { ResolvedRoll } from '../../dice/resolveRolls';
import { emptyBeatPlan } from '../../turn/plan/playerBeatPlan';

function gameWithHp(current: number): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 1,
        players: [{ slotIndex: 0, name: 'Hero', color: '#f00' }],
        dnd: {
            scenarioId: 'sunless-citadel',
            difficulty: 'medium',
            sheets: {
                '0': {
                    id: 'sheet-0',
                    ownerSlot: 0,
                    name: 'Hero',
                    class: 'Fighter',
                    race: 'Human',
                    gender: 'Male',
                    level: 1,
                    hp: { current, max: 10 },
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
                    gold: 0,
                    notes: ''
                }
            },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now()
    };
}

describe('mergePcDamageIntoBookkeepingDiff', () => {
    const beatPlan: PlayerBeatPlan = {
        ...emptyBeatPlan(),
        rolls: [
            { id: 'r1', label: 'Fall damage', kind: 'damage', sheetId: '0', expression: '2d6' }
        ]
    };
    const resolvedRolls: ResolvedRoll[] = [
        { id: 'r1', label: 'Fall damage', kind: 'damage', modifier: 0, total: 7, expression: '2d6' }
    ];

    it('applies hp delta on easy when damage targets a PC', () => {
        const game = gameWithHp(10);
        game.dnd.difficulty = 'easy';
        const { diff, appliedSheetIds } = mergePcDamageIntoBookkeepingDiff(
            { deltas: [], events: [] },
            game,
            beatPlan,
            resolvedRolls,
            { difficulty: 'easy' }
        );
        expect(appliedSheetIds).toEqual(['0']);
        expect(diff.deltas[0]?.hp?.current).toBe(3);
    });

    it('infers PC target from enemy attack vsAc when damage omits sheetId', () => {
        const game = gameWithHp(12);
        game.dnd.sheets['0']!.ac = 16;
        const enemyBeatPlan: PlayerBeatPlan = {
            ...emptyBeatPlan(),
            rolls: [
                {
                    id: 'r1',
                    label: 'Zombie attack',
                    kind: 'attack',
                    modifier: 3,
                    vsAc: 16
                },
                {
                    id: 'r2',
                    label: 'Zombie damage',
                    kind: 'damage',
                    expression: '1d4+1',
                    onlyIfRollId: 'r1'
                }
            ]
        };
        const rolls: ResolvedRoll[] = [
            {
                id: 'r1',
                label: 'Zombie attack',
                kind: 'attack',
                natural: 12,
                modifier: 3,
                total: 15,
                hit: true
            },
            {
                id: 'r2',
                label: 'Zombie damage',
                kind: 'damage',
                modifier: 0,
                total: 2,
                expression: '1d4+1'
            }
        ];
        const { diff, appliedSheetIds } = mergePcDamageIntoBookkeepingDiff(
            { deltas: [], events: [] },
            game,
            enemyBeatPlan,
            rolls,
            { difficulty: 'medium' }
        );
        expect(appliedSheetIds).toEqual(['0']);
        expect(diff.deltas[0]?.hp?.current).toBe(10);
    });

    it('applies hp delta from PC damage roll on medium', () => {
        const game = gameWithHp(10);
        const { diff, appliedSheetIds } = mergePcDamageIntoBookkeepingDiff(
            { deltas: [], events: [] },
            game,
            beatPlan,
            resolvedRolls,
            { difficulty: 'medium' }
        );
        expect(appliedSheetIds).toEqual(['0']);
        expect(diff.deltas[0]?.hp?.current).toBe(3);
    });

    it('skips damage gated by successful save', () => {
        const saveBeatPlan: PlayerBeatPlan = {
            ...emptyBeatPlan(),
            rolls: [
                { id: 's1', label: 'Dex save', kind: 'save', sheetId: '0', ability: 'DEX', dc: 12 },
                {
                    id: 'd1',
                    label: 'Trap damage',
                    kind: 'damage',
                    sheetId: '0',
                    expression: '1d6',
                    onlyIfRollId: 's1'
                }
            ]
        };
        const rolls: ResolvedRoll[] = [
            {
                id: 's1',
                label: 'Dex save',
                kind: 'save',
                natural: 15,
                modifier: 0,
                total: 15,
                success: true
            },
            { id: 'd1', label: 'Trap damage', kind: 'damage', modifier: 0, total: 4, expression: '1d6' }
        ];
        const game = gameWithHp(10);
        const { appliedSheetIds } = mergePcDamageIntoBookkeepingDiff(
            { deltas: [], events: [] },
            game,
            saveBeatPlan,
            rolls,
            { difficulty: 'hard' }
        );
        expect(appliedSheetIds).toEqual([]);
    });

    it('applyPcDamageFromResolvedRolls updates sheets before bookkeeping', () => {
        const game = gameWithHp(12);
        const hpAtTurnStart = captureHpAtTurnStart(game);
        const enemyBeatPlan: PlayerBeatPlan = {
            ...emptyBeatPlan(),
            rolls: [
                {
                    id: 'e1',
                    label: 'Dragon claw',
                    kind: 'attack',
                    modifier: 5,
                    vsAc: 16
                },
                {
                    id: 'e1d',
                    label: 'Dragon claw damage',
                    kind: 'damage',
                    expression: '1d6',
                    sheetId: '0',
                    onlyIfRollId: 'e1'
                }
            ]
        };
        const rolls: ResolvedRoll[] = [
            {
                id: 'e1',
                label: 'Dragon claw',
                kind: 'attack',
                natural: 14,
                modifier: 5,
                total: 19,
                hit: true
            },
            {
                id: 'e1d',
                label: 'Dragon claw damage',
                kind: 'damage',
                modifier: 0,
                total: 6,
                expression: '1d6'
            }
        ];
        const applied = applyPcDamageFromResolvedRolls(game, enemyBeatPlan, rolls, hpAtTurnStart);
        expect(applied).toEqual(['0']);
        expect(game.dnd.sheets['0']?.hp.current).toBe(6);

        const { diff } = mergePcDamageIntoBookkeepingDiff(
            { deltas: [], events: [] },
            game,
            enemyBeatPlan,
            rolls,
            { difficulty: 'medium', hpAtTurnStart }
        );
        expect(diff.deltas[0]?.hp?.current).toBe(6);
    });

    it('applies damage when save fails', () => {
        const saveBeatPlan: PlayerBeatPlan = {
            ...emptyBeatPlan(),
            rolls: [
                { id: 's1', label: 'Dex save', kind: 'save', sheetId: '0', ability: 'DEX', dc: 12 },
                {
                    id: 'd1',
                    label: 'Trap damage',
                    kind: 'damage',
                    sheetId: '0',
                    expression: '1d6',
                    onlyIfRollId: 's1'
                }
            ]
        };
        const rolls: ResolvedRoll[] = [
            {
                id: 's1',
                label: 'Dex save',
                kind: 'save',
                natural: 5,
                modifier: 0,
                total: 5,
                success: false
            },
            { id: 'd1', label: 'Trap damage', kind: 'damage', modifier: 0, total: 4, expression: '1d6' }
        ];
        const game = gameWithHp(10);
        const { diff } = mergePcDamageIntoBookkeepingDiff(
            { deltas: [], events: [] },
            game,
            saveBeatPlan,
            rolls,
            { difficulty: 'medium' }
        );
        expect(diff.deltas[0]?.hp?.current).toBe(6);
    });
});

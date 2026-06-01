import { describe, it, expect } from 'vitest';
import { validateBookkeepingDiff } from './bookkeepingValidation';
import type { BookkeepingDiff } from '@dnd/game-core/bookkeeping/bookkeeping';
import { enforceBookkeepingPolicy } from '@dnd/game-core/bookkeeping/bookkeepingPolicy';
import { createStarterSheet } from '@dnd/game-core/lifecycle/phases';
import {
    ensureCampaignLevelsState,
    projectActiveBlueprintMap,
    switchActiveLevel
} from '@dnd/game-core/level/levelState';
import type { GameRecord } from '@dnd/game-core/types';
import type { PlayerBeatPlan } from '@dnd/game-core/turn/playerBeatPlan';

describe('validateBookkeepingDiff', () => {
    it('warns when beat plan lists spellCasts but no spellSlotUse', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            spellCasts: [{ sheetId: '0', spellLevel: 1 }]
        };
        const warnings = validateBookkeepingDiff('', diff, { beatPlan });
        expect(warnings.some((w) => w.code === 'spell_cast_planned_no_slot_delta')).toBe(true);
    });

    it('no warning when spellSlotUse matches beat plan', () => {
        const diff: BookkeepingDiff = {
            deltas: [{ sheetId: '0', spellSlotUse: { level: 1 } }],
            events: []
        };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            spellCasts: [{ sheetId: '0', spellLevel: 1 }]
        };
        const warnings = validateBookkeepingDiff('', diff, { beatPlan });
        expect(warnings.some((w) => w.code === 'spell_cast_planned_no_slot_delta')).toBe(false);
        expect(warnings.some((w) => w.code === 'spell_cast_plan_mismatch')).toBe(false);
    });

    it('warns when beat plan requests regroup but diff omits partyRegroup and party is still split', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            partyLayout: { regroup: true }
        };
        const warnings = validateBookkeepingDiff('', diff, {
            beatPlan,
            partyGroupCount: 2
        });
        expect(warnings.some((w) => w.code === 'regroup_planned_not_in_diff')).toBe(true);
    });

    it('no regroup warning when beat plan regroup was already applied', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            partyLayout: { regroup: true }
        };
        const warnings = validateBookkeepingDiff('', diff, {
            beatPlan,
            regroupAlreadyApplied: true,
            partyGroupCount: 1
        });
        expect(warnings.some((w) => w.code === 'regroup_planned_not_in_diff')).toBe(false);
    });

    it('no regroup warning when party was never split', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            partyLayout: { regroup: true }
        };
        const warnings = validateBookkeepingDiff('', diff, { beatPlan, partyGroupCount: 1 });
        expect(warnings.some((w) => w.code === 'regroup_planned_not_in_diff')).toBe(false);
    });

    it('warns when client movementIntent present but beat plan movement is none', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: []
        };
        const warnings = validateBookkeepingDiff('', diff, {
            beatPlan,
            clientMovementIntent: { steps: ['w'] }
        });
        expect(warnings.some((w) => w.code === 'client_movement_intent_beat_plan_mismatch')).toBe(
            true
        );
    });

    it('does not warn when movement was resolved from client map intent', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: []
        };
        const warnings = validateBookkeepingDiff('', diff, {
            beatPlan,
            clientMovementIntent: { steps: ['w'] },
            movementSource: 'clientMovementIntent'
        });
        expect(warnings.some((w) => w.code === 'client_movement_intent_beat_plan_mismatch')).toBe(
            false
        );
    });

    it('no door warning after policy merges beat plan doorStates into empty bookkeeping', () => {
        const game: GameRecord = {
            gameId: 'door-merge-val',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 4,
            players: [],
            createdAt: Date.now(),
            dnd: {
                scenarioId: 'sunless-citadel',
                sheets: { '0': createStarterSheet(0, 'Bar', 'Fighter') },
                log: { compressedSummary: '', recentEvents: [] },
                chatTail: []
            }
        };
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'ravine_approach'
        } as import('@dnd/game-core/types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0], 'a');
        switchActiveLevel(game, scenario, 'town_oakhurst', [0], 'town-gate');
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            doorStates: [{ from: 'town-gate', to: 'oakhurst-town-hall', open: true }]
        };
        const raw: BookkeepingDiff = { deltas: [], events: [] };
        const warningsRaw = validateBookkeepingDiff('', raw, {
            beatPlan,
            game,
            anchorSlot: 0
        });
        expect(warningsRaw.some((w) => w.code === 'door_state_planned_not_in_diff')).toBe(true);
        const { diff } = enforceBookkeepingPolicy(raw, game, beatPlan, { anchorSlot: 0 });
        const warningsAfter = validateBookkeepingDiff('', diff, {
            beatPlan,
            game,
            anchorSlot: 0
        });
        expect(warningsAfter.filter((w) => w.code.startsWith('door_state'))).toEqual([]);
        expect(diff.mapUpdate?.doorStates).toEqual([
            { from: 'town-gate', to: 'oakhurst-town-hall', open: true }
        ]);
    });

    it('no spell warning after policy merges beat plan spellCast into empty bookkeeping', () => {
        const sheet = createStarterSheet(1, 'Fifi', 'Wizard', 'Human');
        sheet.spellSlots = { byLevel: { '1': { max: 2, used: 0 } } };
        const game: GameRecord = {
            gameId: 'spell-merge-val',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 4,
            players: [],
            createdAt: Date.now(),
            dnd: {
                scenarioId: 'sunless-citadel',
                sheets: { '1': sheet },
                log: { compressedSummary: '', recentEvents: [] },
                chatTail: []
            }
        };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            spellCasts: [{ sheetId: '1', spellLevel: 1 }]
        };
        const { diff } = enforceBookkeepingPolicy({ deltas: [], events: [] }, game, beatPlan);
        const warnings = validateBookkeepingDiff('', diff, {
            beatPlan,
            sheets: game.dnd.sheets
        });
        expect(warnings.filter((w) => w.code.startsWith('spell_cast'))).toEqual([]);
        expect(diff.deltas[0]?.spellSlotUse).toEqual({ level: 1, count: 1 });
    });

    it('returns no warnings without beat plan context', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [],
            partyRegroup: true
        };
        expect(validateBookkeepingDiff('Bari takes damage.', diff)).toEqual([]);
    });

    it('warns when easy difficulty PC damage roll lacks hp delta', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'd1', label: 'Bite', kind: 'damage', sheetId: '0', expression: '1d6' }
            ]
        };
        const sheet = createStarterSheet(0, 'Bar', 'Fighter');
        const warnings = validateBookkeepingDiff('', diff, {
            beatPlan,
            sheets: { '0': sheet },
            difficulty: 'easy',
            resolvedRolls: [
                { id: 'd1', label: 'Bite', kind: 'damage', modifier: 0, total: 4, expression: '1d6' }
            ]
        });
        expect(warnings.some((w) => w.code === 'pc_damage_roll_no_hp_delta')).toBe(true);
    });

    it('warns on OOC beat when player reports sheet HP not updated and diff has no hp delta', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const warnings = validateBookkeepingDiff('Bookkeeping will sync the sheet.', diff, {
            oocOnlyBeat: true,
            playerTurns: 'If I sustain 24 hp of fire damage, should not my sheet show it? It was not updated.'
        });
        expect(warnings.some((w) => w.code === 'ooc_sheet_hp_missing')).toBe(true);
    });

    it('warns on OOC beat when player reports inventory or gold not on sheet', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const warnings = validateBookkeepingDiff('Bookkeeping will sync your sheet after this scene.', diff, {
            oocOnlyBeat: true,
            playerTurns:
                'It is not yet in my inventory. My sheet still shows 10Gp and 10Sp as it did before.'
        });
        expect(warnings.some((w) => w.code === 'ooc_sheet_loot_missing')).toBe(true);
    });

    it('warns when narrative claims loot acquired but diff has no inventory or currency deltas', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const narrative =
            'You notice that the journal, gold, and jewels are now part of your inventory.';
        const warnings = validateBookkeepingDiff(narrative, diff);
        expect(warnings.some((w) => w.code === 'loot_narrative_no_delta')).toBe(true);
    });

    it('does not warn loot narrative when inventoryAdd is present', () => {
        const diff: BookkeepingDiff = {
            deltas: [
                {
                    sheetId: '0',
                    inventoryAdd: [{ id: 'journal', name: 'Journal' }]
                }
            ],
            events: []
        };
        const narrative = 'The journal is now in your inventory.';
        const warnings = validateBookkeepingDiff(narrative, diff);
        expect(warnings.some((w) => w.code === 'loot_narrative_no_delta')).toBe(false);
    });

    it('warns when medium difficulty PC damage roll lacks hp delta', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'd1', label: 'Fall', kind: 'damage', sheetId: '0', expression: '2d6' }
            ]
        };
        const sheet = createStarterSheet(0, 'Bari', 'Fighter');
        const warnings = validateBookkeepingDiff('', diff, {
            beatPlan,
            sheets: { '0': sheet },
            difficulty: 'medium',
            resolvedRolls: [
                { id: 'd1', label: 'Fall', kind: 'damage', modifier: 0, total: 8, expression: '2d6' }
            ]
        });
        expect(warnings.some((w) => w.code === 'pc_damage_roll_no_hp_delta')).toBe(true);
    });

    it('warns when beat plan defeatedEntities missing from bookkeeping diff', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            defeatedEntities: ['vine-snake', 'root-creature']
        };
        const warnings = validateBookkeepingDiff('', diff, { beatPlan });
        expect(warnings.some((w) => w.code === 'defeated_entities_planned_not_in_diff')).toBe(true);
        expect(warnings.filter((w) => w.code === 'defeated_entities_planned_not_in_diff')).toHaveLength(
            2
        );
    });

    it('no defeat warning when bookkeeping matches beat plan defeatedEntities', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [],
            mapUpdate: {
                entityStates: [{ entityId: 'vine-snake', state: 'defeated' }]
            }
        };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            defeatedEntities: ['vine-snake']
        };
        const warnings = validateBookkeepingDiff('', diff, { beatPlan });
        expect(warnings.some((w) => w.code === 'defeated_entities_planned_not_in_diff')).toBe(false);
    });

    it('warns when combat rolls hit but bookkeeping omits defeated entityStates', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'a1', label: 'Bar attacks', kind: 'attack', sheetId: '0', vsAc: 13 },
                { id: 'd1', label: 'damage', kind: 'damage', expression: '1d8+3', onlyIfRollId: 'a1' }
            ]
        };
        const warnings = validateBookkeepingDiff('', diff, {
            beatPlan,
            resolvedRolls: [
                {
                    id: 'a1',
                    label: 'Bar attacks',
                    kind: 'attack',
                    natural: 15,
                    modifier: 3,
                    total: 18,
                    hit: true
                },
                { id: 'd1', label: 'damage', kind: 'damage', modifier: 0, total: 7, expression: '1d8+3' }
            ]
        });
        expect(warnings.some((w) => w.code === 'defeated_entities_missing_after_combat')).toBe(true);
    });
});

import { describe, it, expect } from 'vitest';
import { validateBookkeepingDiff } from './bookkeepingValidation';
import type { BookkeepingDiff } from '../src/lib/game/bookkeeping/bookkeeping';
import { enforceBookkeepingPolicy } from '../src/lib/game/bookkeeping/bookkeepingPolicy';
import { createStarterSheet } from '../src/lib/game/lifecycle/phases';
import type { GameRecord } from '../src/lib/game/types';
import type { PlayerBeatPlan } from '../src/lib/game/turn/playerBeatPlan';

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
});

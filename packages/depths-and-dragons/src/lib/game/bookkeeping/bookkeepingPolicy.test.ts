import { describe, expect, it } from 'vitest';
import type { BookkeepingDiff } from './bookkeeping';
import { enforceBookkeepingPolicy } from './bookkeepingPolicy';
import type { PlayerBeatPlan } from '../turn/playerBeatPlan';
import type { GameRecord } from '../types';
import { createStarterSheet } from '../lifecycle/phases';

function minimalGame(): GameRecord {
    const sheet = createStarterSheet(0, 'Bari', 'Fighter', 'Human');
    sheet.spellSlots = {
        byLevel: {
            '1': { max: 2, used: 0 },
            '2': { max: 1, used: 0 }
        }
    };
    sheet.spells = [{ id: 'magic-missile', name: 'Magic Missile', level: 1, prepared: true }];
    return {
        gameId: 'policy-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: { '0': sheet },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            campaignLevels: { mode: 'blueprint', activeLevelId: 'ravine_approach', levels: {} }
        }
    };
}

describe('enforceBookkeepingPolicy', () => {
    it('strips spellSlotUse not authorized by beat plan', () => {
        const diff: BookkeepingDiff = {
            deltas: [{ sheetId: '0', spellSlotUse: { level: 1 } }],
            events: []
        };
        const beatPlan: PlayerBeatPlan = { movement: { status: 'none' }, rolls: [] };
        const { diff: out, stats } = enforceBookkeepingPolicy(diff, minimalGame(), beatPlan);
        expect(out.deltas[0]?.spellSlotUse).toBeUndefined();
        expect(stats.strippedSpellSlotUses).toBe(1);
    });

    it('keeps spellSlotUse when beat plan lists spellCast', () => {
        const diff: BookkeepingDiff = {
            deltas: [{ sheetId: '0', spellSlotUse: { level: 1 } }],
            events: []
        };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            spellCasts: [{ sheetId: '0', spellLevel: 1 }]
        };
        const { diff: out, stats } = enforceBookkeepingPolicy(diff, minimalGame(), beatPlan);
        expect(out.deltas[0]?.spellSlotUse).toEqual({ level: 1 });
        expect(stats.strippedSpellSlotUses).toBe(0);
    });

    it('strips partyRegroup without beat plan authorization', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [],
            partyRegroup: true
        };
        const beatPlan: PlayerBeatPlan = { movement: { status: 'none' }, rolls: [] };
        const { diff: out, stats } = enforceBookkeepingPolicy(diff, minimalGame(), beatPlan);
        expect(out.partyRegroup).toBeUndefined();
        expect(stats.strippedPartyRegroup).toBe(true);
    });

    it('strips blueprint map movement fields', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [],
            mapUpdate: {
                move: [{ slot: '0', locationId: 'twisted-grove' }],
                discover: [{ id: 'new-room', label: 'New' }]
            }
        };
        const beatPlan: PlayerBeatPlan = { movement: { status: 'none' }, rolls: [] };
        const { diff: out, stats } = enforceBookkeepingPolicy(diff, minimalGame(), beatPlan);
        expect(out.mapUpdate?.move).toBeUndefined();
        expect(out.mapUpdate?.discover).toBeUndefined();
        expect(stats.strippedBlueprintMovement).toBe(true);
    });
});

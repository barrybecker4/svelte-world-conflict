import { describe, expect, it } from 'vitest';
import {
    aliveTeamIds,
    applyTeamPreset,
    areAllied,
    assignTeamSpawns,
    balancedTeamId,
    clampSlotTeams,
    maxTeamCount,
    isHostile,
    resolveSlotTeamId,
    teamLabel,
    validateTeamSetup
} from './teams';
import { makeTestState } from '#lib/game/state/testStateFactory.js';
import type { PlayerSlot } from '#lib/game/entities/gameTypes.js';

describe('teams helpers', () => {
    it('treats same team as allied and different teams as hostile', () => {
        const state = makeTestState(4);
        state.players[0]!.teamId = 0;
        state.players[1]!.teamId = 0;
        state.players[2]!.teamId = 1;
        state.players[3]!.teamId = 1;

        expect(areAllied(state, 0, 1)).toBe(true);
        expect(areAllied(state, 0, 2)).toBe(false);
        expect(isHostile(state, 0, 2)).toBe(true);
        expect(isHostile(state, 0, 0)).toBe(false);
    });

    it('labels teams A/B', () => {
        expect(teamLabel(0)).toBe('Team A');
        expect(teamLabel(1)).toBe('Team B');
    });

    it('applies FFA and alternate presets', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', name: 'A' },
            { slotIndex: 1, type: 'AI', name: 'B' },
            { slotIndex: 2, type: 'AI', name: 'C' },
            { slotIndex: 3, type: 'AI', name: 'D' }
        ];
        const ffa = applyTeamPreset(slots, 'ffa');
        expect(ffa.map(s => s.teamId)).toEqual([0, 1, 2, 3]);

        const alternate = applyTeamPreset(slots, 'alternate');
        expect(alternate.map(s => s.teamId)).toEqual([0, 1, 0, 1]);
    });

    it('puts the host and pre-added AI on opposite teams', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', name: 'Host' },
            { slotIndex: 1, type: 'AI', name: 'Bot' }
        ];
        expect(applyTeamPreset(slots, 'alternate').map(s => s.teamId)).toEqual([0, 1]);
    });

    it('caps team choices below one team per seat', () => {
        expect(maxTeamCount(2)).toBe(2);
        expect(maxTeamCount(4)).toBe(3);
        expect(maxTeamCount(8)).toBe(7);
    });

    it('balances new slots onto the smallest team', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', teamId: 0 },
            { slotIndex: 1, type: 'AI', teamId: 1 }
        ];
        expect(balancedTeamId(slots, 3)).toBe(0);
        expect(balancedTeamId([...slots, { slotIndex: 2, type: 'Open', teamId: 0 }], 3)).toBe(1);
        expect(balancedTeamId([{ slotIndex: 0, type: 'Set', teamId: 0 }], 3)).toBe(1);
    });

    it('moves slots off teams the arena no longer offers', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', teamId: 0 },
            { slotIndex: 1, type: 'AI', teamId: 0 },
            { slotIndex: 2, type: 'AI', teamId: 4 }
        ];
        expect(clampSlotTeams(slots, 2).map(s => s.teamId)).toEqual([0, 0, 1]);
    });

    it('validates teams mode needs two teams', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', teamId: 0 },
            { slotIndex: 1, type: 'AI', teamId: 0 }
        ];
        expect(validateTeamSetup(slots, 'teams')).toMatch(/two teams/i);
        expect(validateTeamSetup(slots, 'ffa')).toBeNull();
        slots[1]!.teamId = 1;
        expect(validateTeamSetup(slots, 'teams')).toBeNull();
    });

    it('resolves FFA slot teams to unique ids', () => {
        expect(resolveSlotTeamId({ slotIndex: 2, type: 'AI', teamId: 0 }, 'ffa')).toBe(2);
        expect(resolveSlotTeamId({ slotIndex: 2, type: 'AI', teamId: 0 }, 'teams')).toBe(0);
    });

    it('clusters teammate spawns', () => {
        const players = [
            { slotIndex: 0, teamId: 0 },
            { slotIndex: 1, teamId: 1 },
            { slotIndex: 2, teamId: 0 },
            { slotIndex: 3, teamId: 1 }
        ] as Parameters<typeof assignTeamSpawns>[0];

        const spawns = [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 1000, y: 1000 },
            { x: 1100, y: 1000 }
        ];
        const assigned = assignTeamSpawns(players, spawns);
        const dTeam0 =
            (assigned[0]!.x - assigned[2]!.x) ** 2 + (assigned[0]!.y - assigned[2]!.y) ** 2;
        const dCross =
            (assigned[0]!.x - assigned[1]!.x) ** 2 + (assigned[0]!.y - assigned[1]!.y) ** 2;
        expect(dTeam0).toBeLessThan(dCross);
    });

    it('reports alive team ids', () => {
        const state = makeTestState(3);
        state.players[0]!.teamId = 0;
        state.players[1]!.teamId = 0;
        state.players[2]!.teamId = 1;
        state.players[1]!.eliminated = true;
        expect(aliveTeamIds(state)).toEqual([0, 1]);
    });
});

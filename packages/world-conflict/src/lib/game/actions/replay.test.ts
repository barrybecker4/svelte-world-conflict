import { describe, expect, it } from 'vitest';
import { reduceWorldConflict } from '#lib/game/actions/reduce.js';
import type { WorldConflictAction } from '#lib/game/actions/types.js';
import { Region } from '#lib/game/entities/Region.js';
import type { GameStateData, Player } from '#lib/game/entities/gameTypes.js';

function createPlayer(slotIndex: number, name: string): Player {
    return {
        slotIndex,
        name,
        color: slotIndex === 0 ? '#ff0000' : '#0000ff',
        isAI: false
    };
}

function createReplayState(seed: string): GameStateData {
    const players = [createPlayer(0, 'Attacker'), createPlayer(1, 'Defender')];
    const regions = [
        new Region({
            index: 0,
            name: 'Source',
            neighbors: [1],
            x: 100,
            y: 100,
            hasTemple: false,
            points: []
        }),
        new Region({
            index: 1,
            name: 'Target',
            neighbors: [0],
            x: 200,
            y: 100,
            hasTemple: false,
            points: []
        })
    ];

    return {
        id: 1,
        gameId: 'wc-replay',
        turnNumber: 1,
        currentPlayerSlot: 0,
        players,
        regions,
        movesRemaining: 3,
        maxTurns: 100,
        ownersByRegion: { 0: 0, 1: 1 },
        soldiersByRegion: {
            0: Array.from({ length: 5 }, (_, i) => ({ i: i + 1 })),
            1: Array.from({ length: 2 }, (_, i) => ({ i: i + 100 }))
        },
        templesByRegion: {},
        faithByPlayer: { 0: 100, 1: 100 },
        conqueredRegions: [],
        eliminatedPlayers: [],
        actionSeq: 0,
        rngSeed: seed
    };
}

function cloneState(state: GameStateData): GameStateData {
    return JSON.parse(JSON.stringify(state));
}

function runSequence(state: GameStateData, actions: WorldConflictAction[]) {
    for (const action of actions) {
        reduceWorldConflict(state, action);
    }
}

describe('reduceWorldConflict replay', () => {
    it('produces identical state when replaying the same action sequence twice', () => {
        const actions: WorldConflictAction[] = [
            { type: 'armyMove', slotIndex: 0, source: 0, destination: 1, count: 3 },
            { type: 'endTurn', slotIndex: 0 }
        ];

        const a = cloneState(createReplayState('wc-replay-deterministic'));
        const b = cloneState(createReplayState('wc-replay-deterministic'));

        runSequence(a, actions);
        runSequence(b, actions);

        expect(a.actionSeq).toBe(b.actionSeq);
        expect(a.actionSeq).toBe(2);
        expect(a.currentPlayerSlot).toBe(b.currentPlayerSlot);
        expect(a.ownersByRegion).toEqual(b.ownersByRegion);
        expect(a.soldiersByRegion).toEqual(b.soldiersByRegion);
        expect(a.faithByPlayer).toEqual(b.faithByPlayer);
        expect(a.turnNumber).toBe(b.turnNumber);
    });

    it('increments actionSeq once per applied action', () => {
        const state = createReplayState('wc-replay-seq');
        reduceWorldConflict(state, { type: 'armyMove', slotIndex: 0, source: 0, destination: 1, count: 1 });
        expect(state.actionSeq).toBe(1);
        reduceWorldConflict(state, { type: 'endTurn', slotIndex: 0 });
        expect(state.actionSeq).toBe(2);
    });
});

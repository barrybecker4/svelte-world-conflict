import { describe, expect, it, vi } from 'vitest';
import { Region } from '#lib/game/entities/Region.js';
import type { GameStateData, Player } from '#lib/game/entities/gameTypes.js';
import { WorldConflictSyncClient } from './WorldConflictSyncClient';

function createPlayer(slotIndex: number): Player {
    return { slotIndex, name: `P${slotIndex}`, color: '#fff', isAI: false };
}

function minimalState(): GameStateData {
    return {
        id: 1,
        gameId: 'wc-sync',
        turnNumber: 1,
        currentPlayerSlot: 0,
        movesRemaining: 3,
        ownersByRegion: { 0: 0, 1: 1 },
        soldiersByRegion: {
            0: [{ i: 1 }, { i: 2 }],
            1: [{ i: 3 }]
        },
        templesByRegion: {},
        faithByPlayer: { 0: 10, 1: 10 },
        players: [createPlayer(0), createPlayer(1)],
        regions: [
            new Region({ index: 0, name: 'A', neighbors: [1], x: 0, y: 0, hasTemple: false, points: [] }),
            new Region({ index: 1, name: 'B', neighbors: [0], x: 1, y: 0, hasTemple: false, points: [] })
        ],
        actionSeq: 0,
        rngSeed: 'wc-sync-test'
    };
}

describe('WorldConflictSyncClient', () => {
    it('notifies listeners registered before reset', () => {
        const client = new WorldConflictSyncClient();
        const initial = minimalState();
        const onChange = vi.fn();
        client.onStateChange(onChange);

        client.reset(initial);

        expect(onChange).toHaveBeenCalledOnce();
        expect(onChange.mock.calls[0]![0]).not.toBe(initial);
        expect(onChange.mock.calls[0]![0].actionSeq).toBe(0);
    });

    it('applyAction emits a new state reference', () => {
        const client = new WorldConflictSyncClient();
        client.reset(minimalState());

        const refs: GameStateData[] = [];
        client.onStateChange(state => refs.push(state));

        const before = client.getSnapshot().state;
        const applied = client.applyAction(1, {
            type: 'armyMove',
            slotIndex: 0,
            source: 0,
            destination: 1,
            count: 1
        });

        expect(applied).toBe(true);
        const after = client.getSnapshot().state;
        expect(after).not.toBe(before);
        expect(after!.actionSeq).toBe(1);
        expect(refs.at(-1)).toBe(after);
    });

    it('resync applies authoritative snapshot from API-shaped payload', async () => {
        const client = new WorldConflictSyncClient();
        client.reset(minimalState());

        const authoritative = minimalState();
        authoritative.actionSeq = 5;
        authoritative.movesRemaining = 1;

        await client.resyncFromRoom(async () => ({ worldConflictState: authoritative }), 'wc-sync');

        expect(client.getSnapshot().localSeq).toBe(5);
        expect(client.getSnapshot().state?.movesRemaining).toBe(1);
    });
});

import { describe, expect, it, vi } from 'vitest';
import { GalacticGameStateFactory } from '$lib/game/state/GalacticGameStateFactory';
import type { GalacticGameStateData, PlayerSlot } from '$lib/game/entities/gameTypes';
import { GALACTIC_CONSTANTS } from '$lib/game/constants/gameConstants';
import { GalacticConflictSyncClient } from './GalacticConflictSyncClient';

function minimalState(): GalacticGameStateData {
    const playerSlots: PlayerSlot[] = [
        { slotIndex: 0, type: 'Set', name: 'P0' },
        { slotIndex: 1, type: 'Set', name: 'P1' }
    ];
    return GalacticGameStateFactory.createInitialState(
        'gc-sync',
        playerSlots,
        {
            neutralPlanetCount: 0,
            armadaSpeed: 100,
            gameDuration: 30,
            stateBroadcastInterval: 1000,
            neutralShipsMin: 1,
            neutralShipsMultiplierMax: 1,
            productionRate: GALACTIC_CONSTANTS.DEFAULT_PRODUCTION_RATE
        },
        'gc-sync-test'
    ).toJSON();
}

describe('GalacticConflictSyncClient', () => {
    it('notifies listeners registered before reset', () => {
        const client = new GalacticConflictSyncClient();
        const initial = minimalState();
        const onChange = vi.fn();
        client.onStateChange(onChange);

        client.reset(initial);

        expect(onChange).toHaveBeenCalledOnce();
        expect(onChange.mock.calls[0]![0]).not.toBe(initial);
        expect(onChange.mock.calls[0]![0].actionSeq).toBe(0);
    });

    it('applyAction emits a new state reference', () => {
        const client = new GalacticConflictSyncClient();
        const initial = minimalState();
        initial.resourcesByPlayer[0] = 500;
        client.reset(initial);

        const ownedPlanet = initial.planets.find(p => p.ownerId === 0)!;

        const refs: GalacticGameStateData[] = [];
        client.onStateChange(state => refs.push(state));

        const before = client.getSnapshot().state;
        const applied = client.applyAction(1, {
            type: 'buildShips',
            slotIndex: 0,
            planetId: ownedPlanet.id,
            shipCount: 1
        });

        expect(applied).toBe('ok');
        const after = client.getSnapshot().state;
        expect(after).not.toBe(before);
        expect(after!.actionSeq).toBe(1);
        expect(refs.at(-1)).toBe(after);
    });

    it('resync applies authoritative snapshot from API-shaped payload', async () => {
        const client = new GalacticConflictSyncClient();
        client.reset(minimalState());

        const authoritative = minimalState();
        authoritative.actionSeq = 5;
        authoritative.resourcesByPlayer[0] = 42;

        await client.resyncFromRoom(
            async () => ({ gameState: authoritative, actionSeq: 5 }),
            'gc-sync'
        );

        expect(client.getSnapshot().localSeq).toBe(5);
        expect(client.getSnapshot().state?.resourcesByPlayer[0]).toBe(42);
    });
});

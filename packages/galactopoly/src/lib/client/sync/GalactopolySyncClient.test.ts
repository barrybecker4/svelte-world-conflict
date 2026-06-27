import { describe, expect, it, vi } from 'vitest';
import { GalactopolyGameStateFactory } from '$lib/game/state/GalactopolyGameStateFactory';
import type { GalactopolyGameStateData, GameSettings, PlayerSlot } from '$lib/game/entities/gameTypes';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import { GalactopolySyncClient } from './GalactopolySyncClient';

const defaultSettings: GameSettings = {
    planetsCostMultiple: 1,
    fixedLotteryPayout: 500,
    lotteryIncludesFees: true,
    hyperwarpPassingAmount: 200
};

function minimalState(): GalactopolyGameStateData {
    const playerSlots: PlayerSlot[] = [
        { slotIndex: 0, type: 'Set', defaultName: 'P0' },
        { slotIndex: 1, type: 'Set', defaultName: 'P1' }
    ];
    return GalactopolyGameStateFactory.createInitialState(
        'gp-sync',
        playerSlots,
        defaultSettings,
        'gp-sync-test'
    ).toJSON();
}

describe('GalactopolySyncClient', () => {
    it('notifies listeners registered before reset', () => {
        const client = new GalactopolySyncClient();
        const initial = minimalState();
        const onChange = vi.fn();
        client.onStateChange(onChange);

        client.reset(initial);

        expect(onChange).toHaveBeenCalledOnce();
        expect(onChange.mock.calls[0]![0].actionSeq).toBe(0);
    });

    it('applyAction updates seq and state', () => {
        const client = new GalactopolySyncClient();
        const initial = minimalState();
        const playerSlot = initial.currentPlayerSlot;
        const propertyId = 1;
        initial.playerCredits[playerSlot] = PropertyManager.getPropertyPrice(propertyId) + 100;
        client.reset(initial);

        const applied = client.applyAction(1, {
            type: 'buyProperty',
            playerSlot,
            propertyId
        });

        expect(applied).toBe('ok');
        expect(client.getSnapshot().localSeq).toBe(1);
        expect(client.getSnapshot().state!.playerProperties[playerSlot]).toContain(propertyId);
    });

    it('returns duplicate for same seq', () => {
        const client = new GalactopolySyncClient();
        client.reset(minimalState());

        client.applyAction(1, { type: 'playerDisconnected', playerSlot: 1 });
        const dup = client.applyAction(1, { type: 'playerDisconnected', playerSlot: 1 });

        expect(dup).toBe('duplicate');
    });

    it('returns stale when action seq is behind local seq', () => {
        const client = new GalactopolySyncClient();
        client.reset(minimalState());

        client.applyAction(1, { type: 'playerDisconnected', playerSlot: 1 });
        client.applyAction(2, { type: 'playerDisconnected', playerSlot: 0 });

        const stale = client.applyAction(1, { type: 'playerDisconnected', playerSlot: 1 });
        expect(stale).toBe('stale');
        expect(client.getSnapshot().localSeq).toBe(2);
    });

    it('resync applies authoritative snapshot', async () => {
        const client = new GalactopolySyncClient();
        client.reset(minimalState());

        const authoritative = minimalState();
        authoritative.actionSeq = 5;
        authoritative.playerCredits[0] = 9999;

        await client.resyncFromRoom(async () => ({ gameState: authoritative, actionSeq: 5 }), 'gp-sync');

        expect(client.getSnapshot().localSeq).toBe(5);
        expect(client.getSnapshot().state!.playerCredits[0]).toBe(9999);
    });
});

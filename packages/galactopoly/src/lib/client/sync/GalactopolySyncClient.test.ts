import { describe, expect, it, vi } from 'vitest';
import { GalactopolyGameStateFactory } from '#lib/game/state/GalactopolyGameStateFactory.js';
import type { GalactopolyGameStateData, GameSettings, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { PropertyManager } from '#lib/game/mechanics/PropertyManager.js';
import { GalactopolySyncClient } from './GalactopolySyncClient';
import { normalizeGameState } from '#lib/client/gameController/GameApiClient.js';
import { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { toMortgagedPropertyIds } from '#lib/game/mechanics/MortgageManager.js';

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

    it('applyAction preserves mortgaged properties when cloning Set state', () => {
        const client = new GalactopolySyncClient();
        const initial = minimalState();
        const playerSlot = initial.currentPlayerSlot;
        const firstPropertyId = 1;
        const secondPropertyId = 3;
        initial.playerCredits[playerSlot] = 5000;
        client.reset(initial);

        client.applyAction(1, {
            type: 'buyProperty',
            playerSlot,
            propertyId: firstPropertyId
        });
        client.applyAction(2, {
            type: 'buyProperty',
            playerSlot,
            propertyId: secondPropertyId
        });
        client.applyAction(3, {
            type: 'mortgage',
            playerSlot,
            propertyId: firstPropertyId,
            action: 'mortgage'
        });

        const state = client.getSnapshot().state!;
        expect(GalactopolyGameState.fromJSON(state).isPropertyMortgaged(firstPropertyId)).toBe(true);
        expect(GalactopolyGameState.fromJSON(state).isPropertyMortgaged(secondPropertyId)).toBe(false);
    });

    it('applySnapshot preserves mortgaged properties from normalized API state', () => {
        const client = new GalactopolySyncClient();
        client.reset(minimalState());

        const apiState = minimalState();
        apiState.actionSeq = 2;
        apiState.playerProperties[0] = [1];
        apiState.mortgagedProperties = [1] as unknown as Set<number>;

        client.applySnapshot(normalizeGameState(apiState), 2);

        const state = client.getSnapshot().state!;
        expect(GalactopolyGameState.fromJSON(state).isPropertyMortgaged(1)).toBe(true);
    });

    it('applyAction does not mutate live sync state before replacement', () => {
        const client = new GalactopolySyncClient();
        const initial = minimalState();
        initial.mortgagedProperties = [1] as unknown as Set<number>;
        client.reset(initial);

        const liveState = client.getSnapshot().state!;
        const before = [...toMortgagedPropertyIds(liveState.mortgagedProperties)];

        client.applyAction(1, {
            type: 'playerDisconnected',
            playerSlot: 1
        });

        expect(toMortgagedPropertyIds(liveState.mortgagedProperties)).toEqual(before);
    });

    it('applyAction reuses trade id from wire presentation for tradeOffer (issue #558)', () => {
        const client = new GalactopolySyncClient();
        const initial = minimalState();
        initial.currentPlayerSlot = 0;
        initial.playerCredits[0] = 5000;
        initial.playerCredits[1] = 5000;
        initial.playerProperties[0] = [1];
        client.reset(initial);

        const serverTradeId = 'trade-server-authoritative';
        const applied = client.applyAction(1, {
            type: 'tradeOffer',
            playerSlot: 0,
            recipientSlot: 1,
            initiatorProperties: [1],
            recipientProperties: [],
            initiatorMoney: 0,
            recipientMoney: 235,
            presentation: {
                tradeOffer: {
                    id: serverTradeId,
                    initiatorSlot: 0,
                    recipientSlot: 1,
                    initiatorProperties: [1],
                    recipientProperties: [],
                    initiatorMoney: 0,
                    recipientMoney: 235,
                    status: 'pending',
                    createdAt: 100,
                    lastUpdated: 100
                }
            }
        });

        expect(applied).toBe('ok');
        expect(client.getSnapshot().state!.pendingTrades).toHaveLength(1);
        expect(client.getSnapshot().state!.pendingTrades![0]!.id).toBe(serverTradeId);
    });

    it('applyAction uses authoritative roll from wire presentation', () => {
        const client = new GalactopolySyncClient();
        const initial = minimalState();
        initial.hasRolled = false;
        client.reset(initial);

        const playerSlot = initial.currentPlayerSlot;
        const authoritativeRoll = { die1: 4, die2: 5, total: 9, isDoubles: false };

        const applied = client.applyAction(1, {
            type: 'roll',
            playerSlot,
            presentation: {
                rollResult: authoritativeRoll,
                movementReplays: [
                    {
                        id: 'movement-test-1',
                        playerSlotIndex: playerSlot,
                        fromPosition: initial.playerPositions[playerSlot] ?? 10,
                        toPosition: ((initial.playerPositions[playerSlot] ?? 10) + 9) % 40,
                        spaces: 9,
                        isDiagonal: false,
                        timestamp: Date.now(),
                        diceRoll: { die1: 4, die2: 5, total: 9 }
                    }
                ]
            }
        });

        expect(applied).toBe('ok');
        expect(client.getSnapshot().state!.lastDiceRoll).toEqual(authoritativeRoll);
    });

    it('applyAction uses authoritative jail doubles from wire presentation', () => {
        const client = new GalactopolySyncClient();
        const initial = minimalState();
        const playerSlot = initial.currentPlayerSlot;
        initial.currentPlayerSlot = playerSlot;
        initial.playersInJail = { [playerSlot]: { turns: 0, canPay: true } };
        initial.playerPositions[playerSlot] = 0;
        initial.hasRolled = false;
        client.reset(initial);

        const authoritativeRoll = { die1: 5, die2: 5, total: 10, isDoubles: true };

        const applied = client.applyAction(1, {
            type: 'jailAction',
            playerSlot,
            action: 'roll-doubles',
            presentation: {
                rollResult: authoritativeRoll,
                movementReplays: [
                    {
                        id: 'jail-escape-test',
                        playerSlotIndex: playerSlot,
                        fromPosition: 0,
                        toPosition: 10,
                        spaces: 10,
                        isDiagonal: false,
                        timestamp: Date.now(),
                        diceRoll: { die1: 5, die2: 5, total: 10 }
                    }
                ]
            }
        });

        expect(applied).toBe('ok');
        const next = client.getSnapshot().state!;
        expect(next.lastDiceRoll).toEqual(authoritativeRoll);
        expect(next.playersInJail?.[playerSlot]).toBeUndefined();
        expect(next.hasRolled).toBe(true);
    });
});

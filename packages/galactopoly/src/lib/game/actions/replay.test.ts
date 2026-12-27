import { describe, expect, it } from 'vitest';
import { GalactopolyGameStateFactory } from '#lib/game/state/GalactopolyGameStateFactory.js';
import { reduceGalactopoly, toWireAction } from '#lib/game/actions/reduce.js';
import type { GalactopolyAction } from '#lib/game/actions/types.js';
import type { GalactopolyGameStateData, GameSettings, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { PropertyManager } from '#lib/game/mechanics/PropertyManager.js';
import { stateForPersistence } from '#lib/game/actions/stateForPersistence.js';

const defaultSettings: GameSettings = {
    planetsCostMultiple: 1,
    fixedLotteryPayout: 500,
    lotteryIncludesFees: true,
    hyperwarpPassingAmount: 200
};

function createTestState(seed: string): GalactopolyGameStateData {
    const playerSlots: PlayerSlot[] = [
        { slotIndex: 0, type: 'Set', defaultName: 'Player 1' },
        { slotIndex: 1, type: 'Set', defaultName: 'Player 2' }
    ];
    const gs = GalactopolyGameStateFactory.createInitialState('gp-replay-test', playerSlots, defaultSettings, seed);
    return gs.toJSON();
}

function cloneState(state: GalactopolyGameStateData): GalactopolyGameStateData {
    return JSON.parse(JSON.stringify(state)) as GalactopolyGameStateData;
}

function runSequence(state: GalactopolyGameStateData, actions: GalactopolyAction[]) {
    for (const action of actions) {
        reduceGalactopoly(state, action);
    }
}

describe('reduceGalactopoly replay', () => {
    it('produces identical state when replaying buyProperty twice', () => {
        const base = createTestState('gp-replay-buy');
        const playerSlot = base.currentPlayerSlot;
        const propertyId = 1;
        const price = PropertyManager.getPropertyPrice(propertyId);
        base.playerCredits[playerSlot] = price + 500;

        const actions: GalactopolyAction[] = [{ type: 'buyProperty', playerSlot, propertyId }];

        const a = cloneState(base);
        const b = cloneState(base);
        runSequence(a, actions);
        runSequence(b, actions);

        expect(a.actionSeq).toBe(1);
        expect(a.actionSeq).toBe(b.actionSeq);
        expect(a.playerProperties[playerSlot]).toEqual(b.playerProperties[playerSlot]);
        expect(a.playerCredits[playerSlot]).toBe(b.playerCredits[playerSlot]);
    });

    it('increments actionSeq once per applied action', () => {
        const state = createTestState('gp-replay-seq');
        const playerSlot = state.currentPlayerSlot;
        const propertyId = 1;
        state.playerCredits[playerSlot] = PropertyManager.getPropertyPrice(propertyId) + 100;

        reduceGalactopoly(state, { type: 'buyProperty', playerSlot, propertyId });
        expect(state.actionSeq).toBe(1);

        state.hasRolled = true;
        reduceGalactopoly(state, { type: 'endTurn', playerSlot });
        expect(state.actionSeq).toBe(2);
    });

    it('strips movement replays from persisted state', () => {
        const state = createTestState('gp-replay-ephemeral');
        state.recentMovementReplays = [
            {
                id: 'test-replay',
                playerSlotIndex: 0,
                fromPosition: 10,
                toPosition: 15,
                spaces: 5,
                isDiagonal: false,
                timestamp: Date.now()
            }
        ];

        const persisted = stateForPersistence(state);
        expect(persisted.recentMovementReplays).toEqual([]);
    });

    it('persists playerEventHistory across reduce and stateForPersistence', () => {
        const state = createTestState('gp-replay-event-history');
        const playerSlot = state.currentPlayerSlot;
        const propertyId = 1;
        state.playerCredits[playerSlot] = PropertyManager.getPropertyPrice(propertyId) + 100;

        const result = reduceGalactopoly(state, { type: 'buyProperty', playerSlot, propertyId });
        const presentationEvents = result.presentation?.playerEvents ?? [];

        expect(presentationEvents.length).toBeGreaterThan(0);
        expect(state.playerEventHistory?.map(e => e.id)).toEqual(
            [...presentationEvents].reverse().map(e => e.id)
        );

        const persisted = stateForPersistence(state);
        expect(persisted.playerEventHistory?.map(e => e.id)).toEqual(
            state.playerEventHistory?.map(e => e.id)
        );
    });

    it('clears ephemeral replays after roll action', () => {
        const state = createTestState('gp-replay-roll-clear');
        state.hasRolled = false;
        const playerSlot = state.currentPlayerSlot;

        const result = reduceGalactopoly(state, { type: 'roll', playerSlot });

        expect(state.recentMovementReplays).toEqual([]);
        expect(result.presentation?.movementReplays?.length).toBeGreaterThan(0);
    });

    it('tradeAccept is idempotent when the trade was already accepted', () => {
        const state = createTestState('gp-replay-trade-accept');
        state.currentPlayerSlot = 0;
        state.playerCredits[0] = 5000;
        state.playerCredits[1] = 5000;
        state.playerProperties[0] = [1];

        reduceGalactopoly(state, {
            type: 'tradeOffer',
            playerSlot: 0,
            recipientSlot: 1,
            initiatorProperties: [1],
            recipientProperties: [],
            initiatorMoney: 0,
            recipientMoney: 100
        });

        const tradeId = state.pendingTrades![0]!.id;
        reduceGalactopoly(state, { type: 'tradeAccept', playerSlot: 1, tradeId });

        expect(state.pendingTrades).toEqual([]);
        expect(state.playerProperties[1]).toContain(1);
        expect(state.playerCredits[0]).toBe(5100);

        expect(() => {
            reduceGalactopoly(state, { type: 'tradeAccept', playerSlot: 1, tradeId });
        }).not.toThrow();
        expect(state.pendingTrades).toEqual([]);
    });

    it('toWireAction attaches tradeOffer for tradeOffer actions', () => {
        const state = createTestState('gp-replay-trade-wire');
        state.currentPlayerSlot = 0;
        state.playerCredits[0] = 5000;
        state.playerCredits[1] = 5000;
        state.playerProperties[0] = [1];

        const action = {
            type: 'tradeOffer',
            playerSlot: 0,
            recipientSlot: 1,
            initiatorProperties: [1],
            recipientProperties: [],
            initiatorMoney: 0,
            recipientMoney: 100
        } as GalactopolyAction;

        const result = reduceGalactopoly(state, action);
        const wire = toWireAction(action, result);

        expect(wire.presentation?.tradeOffer?.recipientSlot).toBe(1);
        expect(wire.presentation?.playerEvents?.length).toBeGreaterThan(0);
        expect(wire.presentation?.tradeOffer?.id).toBe(state.pendingTrades![0]!.id);
        expect((wire as { tradeId?: string }).tradeId).toBe(state.pendingTrades![0]!.id);
    });

    it('reuses authoritative trade id from wire presentation when reducing tradeOffer (issue #558)', () => {
        const serverState = createTestState('gp-replay-trade-id-server');
        serverState.currentPlayerSlot = 0;
        serverState.playerCredits[0] = 5000;
        serverState.playerCredits[1] = 5000;
        serverState.playerProperties[0] = [1];

        const offerAction = {
            type: 'tradeOffer',
            playerSlot: 0,
            recipientSlot: 1,
            initiatorProperties: [1],
            recipientProperties: [],
            initiatorMoney: 0,
            recipientMoney: 235
        } as GalactopolyAction;

        const serverResult = reduceGalactopoly(serverState, offerAction);
        const wire = toWireAction(offerAction, serverResult);
        const serverTradeId = serverState.pendingTrades![0]!.id;
        expect(wire.presentation?.tradeOffer?.id).toBe(serverTradeId);

        const clientState = createTestState('gp-replay-trade-id-client');
        clientState.currentPlayerSlot = 0;
        clientState.playerCredits[0] = 5000;
        clientState.playerCredits[1] = 5000;
        clientState.playerProperties[0] = [1];

        reduceGalactopoly(clientState, wire, { wirePresentation: wire.presentation });

        expect(clientState.pendingTrades).toHaveLength(1);
        expect(clientState.pendingTrades![0]!.id).toBe(serverTradeId);

        reduceGalactopoly(clientState, { type: 'tradeReject', playerSlot: 1, tradeId: serverTradeId });
        expect(clientState.pendingTrades).toEqual([]);
        expect(clientState.playerEventHistory?.some(e => e.eventType === 'trade-reject')).toBe(true);
    });

    it('tradeReject is idempotent when the trade was already rejected', () => {
        const state = createTestState('gp-replay-trade-reject');
        state.currentPlayerSlot = 0;
        state.playerCredits[0] = 5000;
        state.playerCredits[1] = 5000;
        state.playerProperties[0] = [1];

        reduceGalactopoly(state, {
            type: 'tradeOffer',
            playerSlot: 0,
            recipientSlot: 1,
            initiatorProperties: [1],
            recipientProperties: [],
            initiatorMoney: 0,
            recipientMoney: 100
        });

        const tradeId = state.pendingTrades![0]!.id;
        reduceGalactopoly(state, { type: 'tradeReject', playerSlot: 1, tradeId });
        expect(state.pendingTrades).toEqual([]);

        expect(() => {
            reduceGalactopoly(state, { type: 'tradeReject', playerSlot: 1, tradeId });
        }).not.toThrow();
        expect(state.pendingTrades).toEqual([]);
    });
});

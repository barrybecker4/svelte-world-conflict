import { describe, expect, it } from 'vitest';
import { createTestGameState, createTestPlayer } from '$lib/game/mechanics/__tests__/testHelpers';
import { getActivePlayers } from '$lib/game/mechanics/playerUtils';
import { applyPlayerDisconnected, applyPlayerReconnected } from '$lib/game/actions/commands/turn';
import { TurnManager } from '$lib/game/mechanics/TurnManager';

describe('player reconnect turn order', () => {
    it('skips disconnected humans in turn rotation', () => {
        const state = createTestGameState({
            players: [createTestPlayer(0, 'Barry'), createTestPlayer(1, 'AI', true), createTestPlayer(2, 'Mody')],
            currentPlayerSlot: 1
        });
        state.state.turnOrder = [0, 1, 2];

        applyPlayerDisconnected(state, 2);

        const active = getActivePlayers(state);
        expect(active.map(p => p.slotIndex)).toEqual([0, 1]);

        TurnManager.advanceTurn(state);
        expect(state.currentPlayerSlot).toBe(0);
    });

    it('restores disconnected humans to turn rotation after reconnect', () => {
        const state = createTestGameState({
            players: [createTestPlayer(0, 'Barry'), createTestPlayer(1, 'AI', true), createTestPlayer(2, 'Mody')],
            currentPlayerSlot: 1
        });
        state.state.turnOrder = [0, 1, 2];
        state.state.disconnectedPlayerSlots = [2];

        applyPlayerReconnected(state, 2);

        const active = getActivePlayers(state);
        expect(active.map(p => p.slotIndex)).toEqual([0, 1, 2]);

        TurnManager.advanceTurn(state);
        expect(state.currentPlayerSlot).toBe(2);
    });
});

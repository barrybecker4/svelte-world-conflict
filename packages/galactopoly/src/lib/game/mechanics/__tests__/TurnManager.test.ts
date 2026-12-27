import { describe, it, expect, beforeEach } from 'vitest';
import { TurnManager } from '../TurnManager';
import { createTestGameState, createTestPlayer } from './testHelpers';

describe('TurnManager', () => {
    let state: ReturnType<typeof createTestGameState>;

    beforeEach(() => {
        state = createTestGameState({
            players: [createTestPlayer(0, 'Player 1'), createTestPlayer(1, 'Player 2'), createTestPlayer(2, 'Player 3')]
        });
        state.state.turnOrder = [0, 1, 2];
    });

    describe('advanceTurn', () => {
        it('should advance to next player', () => {
            state.state.currentPlayerSlot = 0;
            const initialTurn = state.state.turnNumber;

            TurnManager.advanceTurn(state);

            expect(state.state.currentPlayerSlot).toBe(1);
            expect(state.state.turnNumber).toBe(initialTurn + 1);
        });

        it('should wrap around to first player', () => {
            state.state.currentPlayerSlot = 2;

            TurnManager.advanceTurn(state);

            expect(state.state.currentPlayerSlot).toBe(0);
        });

        it('should reset turn state flags', () => {
            state.state.currentPlayerSlot = 0;
            state.state.hasRolled = true;
            state.state.doublesCount = 2;
            state.state.canBuild = true;
            state.state.lastDiceRoll = { die1: 3, die2: 3, total: 6, isDoubles: true };

            TurnManager.advanceTurn(state);

            expect(state.state.hasRolled).toBe(false);
            expect(state.state.doublesCount).toBe(0);
            expect(state.state.canBuild).toBe(false);
            expect(state.state.lastDiceRoll).toBeUndefined();
        });

        it('should end game when only one player remains', () => {
            state.state.eliminatedPlayers = [1, 2];
            state.state.currentPlayerSlot = 0;

            TurnManager.advanceTurn(state);

            expect(state.state.status).toBe('COMPLETED');
            expect(state.state.endResult).toBe(state.players[0]);
        });

        it('should end game as drawn when no players remain', () => {
            state.state.eliminatedPlayers = [0, 1, 2];
            state.state.currentPlayerSlot = 0;

            TurnManager.advanceTurn(state);

            expect(state.state.status).toBe('COMPLETED');
            expect(state.state.endResult).toBe('DRAWN_GAME');
        });

        it('should skip eliminated players', () => {
            state.state.eliminatedPlayers = [1];
            state.state.currentPlayerSlot = 0;

            TurnManager.advanceTurn(state);

            // Should skip player 1 and go to player 2
            expect(state.state.currentPlayerSlot).toBe(2);
        });

        it('should handle single active player', () => {
            state.state.eliminatedPlayers = [1, 2];
            state.state.currentPlayerSlot = 0;

            TurnManager.advanceTurn(state);

            expect(state.state.status).toBe('COMPLETED');
        });
    });

    describe('canEndTurn', () => {
        it('should return true when player has rolled and cannot roll again', () => {
            state.state.currentPlayerSlot = 0;
            state.state.hasRolled = true;
            state.state.lastDiceRoll = { die1: 3, die2: 4, total: 7, isDoubles: false };

            const canEnd = TurnManager.canEndTurn(state, 0);

            expect(canEnd).toBe(true);
        });

        it("should return false when it is not player's turn", () => {
            state.state.currentPlayerSlot = 1;
            state.state.hasRolled = true;

            const canEnd = TurnManager.canEndTurn(state, 0);

            expect(canEnd).toBe(false);
        });

        it('should return false when player has not rolled', () => {
            state.state.currentPlayerSlot = 0;
            state.state.hasRolled = false;

            const canEnd = TurnManager.canEndTurn(state, 0);

            expect(canEnd).toBe(false);
        });

        it('should return false when player rolled doubles and can roll again', () => {
            state.state.currentPlayerSlot = 0;
            state.state.hasRolled = true;
            state.state.lastDiceRoll = { die1: 3, die2: 3, total: 6, isDoubles: true };
            state.state.doublesCount = 1; // Less than 3

            const canEnd = TurnManager.canEndTurn(state, 0);

            expect(canEnd).toBe(false);
        });

        it('should return true when player rolled 3 doubles (must end turn)', () => {
            state.state.currentPlayerSlot = 0;
            state.state.hasRolled = true;
            state.state.lastDiceRoll = { die1: 3, die2: 3, total: 6, isDoubles: true };
            state.state.doublesCount = 3; // 3 doubles = go to jail, turn ends

            const canEnd = TurnManager.canEndTurn(state, 0);

            expect(canEnd).toBe(true);
        });

        it('should return false when a purchase decision is still pending', () => {
            state.state.currentPlayerSlot = 0;
            state.state.hasRolled = true;
            state.state.lastDiceRoll = { die1: 2, die2: 3, total: 5, isDoubles: false };
            state.state.pendingPurchase = { propertyId: 1, playerSlot: 0 };

            expect(TurnManager.canEndTurn(state, 0)).toBe(false);
        });
    });

    describe('eliminatePlayer', () => {
        it('should eliminate player and return properties to bank', () => {
            const propertyId = 1;
            state.addProperty(0, propertyId);
            state.addBuilding(0, propertyId, 'colony');

            TurnManager.eliminatePlayer(state, 0);

            expect(state.isPlayerEliminated(0)).toBe(true);
            expect(state.getPropertyOwner(propertyId)).toBeUndefined();
            expect(state.state.buildings[0]).toEqual([]);
        });

        it('should unmortgage properties when eliminating player', () => {
            const propertyId = 1;
            state.addProperty(0, propertyId);
            state.mortgageProperty(propertyId);

            TurnManager.eliminatePlayer(state, 0);

            expect(state.isPropertyMortgaged(propertyId)).toBe(false);
        });

        it('should not eliminate player twice', () => {
            TurnManager.eliminatePlayer(state, 0);
            const firstElimination = state.state.eliminatedPlayers.length;

            TurnManager.eliminatePlayer(state, 0);

            expect(state.state.eliminatedPlayers.length).toBe(firstElimination);
        });

        it('should advance turn if eliminated player was current player', () => {
            state.state.currentPlayerSlot = 0;
            const initialTurn = state.state.turnNumber;

            TurnManager.eliminatePlayer(state, 0);

            expect(state.state.currentPlayerSlot).not.toBe(0);
            expect(state.state.turnNumber).toBe(initialTurn + 1);
        });

        it('should not advance turn if eliminated player was not current player', () => {
            state.state.currentPlayerSlot = 1;
            const initialTurn = state.state.turnNumber;

            TurnManager.eliminatePlayer(state, 0);

            expect(state.state.currentPlayerSlot).toBe(1);
            expect(state.state.turnNumber).toBe(initialTurn);
        });
    });
});

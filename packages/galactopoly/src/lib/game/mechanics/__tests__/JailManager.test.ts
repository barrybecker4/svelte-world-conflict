import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JailManager } from '../JailManager';
import { createTestGameState } from './testHelpers';
import { GALACTOPOLY_CONSTANTS } from '../../constants/gameConstants';

describe('JailManager', () => {
    let state: ReturnType<typeof createTestGameState>;

    beforeEach(() => {
        state = createTestGameState();
    });

    describe('payToGetOut', () => {
        it('should successfully pay to get out of jail', () => {
            state.putPlayerInJail(0);
            const initialCredits = state.getPlayerCredits(0);

            const result = JailManager.payToGetOut(state, 0);

            expect(result.success).toBe(true);
            expect(state.isPlayerInJail(0)).toBe(false);
            expect(state.getPlayerCredits(0)).toBe(initialCredits - GALACTOPOLY_CONSTANTS.JAIL_FINE);
        });

        it('should fail when player is not in jail', () => {
            const result = JailManager.payToGetOut(state, 0);

            expect(result.success).toBe(false);
            expect(result.error).toBe('Player is not in jail');
        });

        it('should fail when player cannot pay', () => {
            state.putPlayerInJail(0);
            state.state.playersInJail[0]!.canPay = false;

            const result = JailManager.payToGetOut(state, 0);

            expect(result.success).toBe(false);
            expect(result.error).toBe('Cannot pay to get out of jail');
        });

        it('should fail when player cannot afford fine', () => {
            state.putPlayerInJail(0);
            state.state.playerCredits[0] = GALACTOPOLY_CONSTANTS.JAIL_FINE - 1;

            const result = JailManager.payToGetOut(state, 0);

            expect(result.success).toBe(false);
            expect(result.error).toBe('Insufficient credits');
        });
    });

    describe('useGetOutOfJailCard', () => {
        it('should successfully use Get Out of Jail Free card', () => {
            state.putPlayerInJail(0);
            state.addGetOutOfJailCard(0);
            const initialCardCount = state.getGetOutOfJailCards(0);

            const result = JailManager.useGetOutOfJailCard(state, 0);

            expect(result.success).toBe(true);
            expect(state.isPlayerInJail(0)).toBe(false);
            expect(state.getGetOutOfJailCards(0)).toBe(initialCardCount - 1);
        });

        it('should fail when player is not in jail', () => {
            state.addGetOutOfJailCard(0);

            const result = JailManager.useGetOutOfJailCard(state, 0);

            expect(result.success).toBe(false);
            expect(result.error).toBe('Player is not in jail');
        });

        it('should fail when player has no Get Out of Jail Free cards', () => {
            state.putPlayerInJail(0);

            const result = JailManager.useGetOutOfJailCard(state, 0);

            expect(result.success).toBe(false);
            expect(result.error).toBe('No Get Out of Jail Free cards');
        });
    });

    describe('rollDoubles', () => {
        it('should successfully get out of jail on doubles', () => {
            state.putPlayerInJail(0);
            vi.spyOn(state.rng, 'nextInt').mockReturnValueOnce(3).mockReturnValueOnce(3);

            const result = JailManager.rollDoubles(state, 0);

            expect(result.success).toBe(true);
            expect(result.isDoubles).toBe(true);
            expect(state.isPlayerInJail(0)).toBe(false);
            expect(state.state.hasRolled).toBe(true);
            expect(state.state.doublesCount).toBe(0);
        });

        it('should use authoritative roll when provided', () => {
            state.putPlayerInJail(0);

            const result = JailManager.rollDoubles(state, 0, {
                die1: 6,
                die2: 6,
                total: 12,
                isDoubles: true
            });

            expect(result.success).toBe(true);
            expect(result.roll).toEqual({ die1: 6, die2: 6, total: 12, isDoubles: true });
            expect(state.state.lastDiceRoll).toEqual({ die1: 6, die2: 6, total: 12, isDoubles: true });
        });

        it('should increment jail turns on non-doubles', () => {
            state.putPlayerInJail(0);
            // Mock dice roll to return non-doubles
            const mockRoll = { die1: 3, die2: 4, total: 7, isDoubles: false };
            vi.spyOn(state.rng, 'nextInt').mockReturnValueOnce(3).mockReturnValueOnce(4);

            const result = JailManager.rollDoubles(state, 0);

            expect(result.success).toBe(false);
            expect(result.isDoubles).toBe(false);
            expect(state.isPlayerInJail(0)).toBe(true);
            const jailStatus = state.getJailStatus(0);
            expect(jailStatus?.turns).toBe(1);
        });

        it('should force payment after 3 turns if player can afford', () => {
            state.putPlayerInJail(0);
            state.state.playersInJail[0]!.turns = 2;
            state.state.playersInJail[0]!.canPay = false;
            // Mock non-doubles
            vi.spyOn(state.rng, 'nextInt').mockReturnValueOnce(1).mockReturnValueOnce(2);
            const initialCredits = state.getPlayerCredits(0);

            const result = JailManager.rollDoubles(state, 0);

            expect(result.success).toBe(true); // Forced payment
            expect(result.isDoubles).toBe(false);
            expect(state.isPlayerInJail(0)).toBe(false);
            expect(state.getPlayerCredits(0)).toBe(initialCredits - GALACTOPOLY_CONSTANTS.JAIL_FINE);
        });

        it('should not force payment after 3 turns if player cannot afford', () => {
            state.putPlayerInJail(0);
            state.state.playersInJail[0]!.turns = 2;
            state.state.playersInJail[0]!.canPay = false;
            state.state.playerCredits[0] = GALACTOPOLY_CONSTANTS.JAIL_FINE - 1;
            // Mock non-doubles
            vi.spyOn(state.rng, 'nextInt').mockReturnValueOnce(1).mockReturnValueOnce(2);

            const result = JailManager.rollDoubles(state, 0);

            expect(result.success).toBe(false);
            expect(state.isPlayerInJail(0)).toBe(true);
            const jailStatus = state.getJailStatus(0);
            expect(jailStatus?.canPay).toBe(true); // Can pay flag set
        });

        it('should fail when player is not in jail', () => {
            const result = JailManager.rollDoubles(state, 0);

            expect(result.success).toBe(false);
            expect(result.error).toBe('Player is not in jail');
        });

        it('should update lastDiceRoll in state', () => {
            state.putPlayerInJail(0);
            vi.spyOn(state.rng, 'nextInt').mockReturnValueOnce(2).mockReturnValueOnce(2);

            JailManager.rollDoubles(state, 0);

            expect(state.state.lastDiceRoll).toBeDefined();
            expect(state.state.lastDiceRoll?.isDoubles).toBe(true);
        });
    });
});

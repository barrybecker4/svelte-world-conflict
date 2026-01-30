import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { AiJailEscapeStrategies } from './AiJailEscapeStrategies';
import { GalactopolyGameStateFactory } from '$lib/game/state/GalactopolyGameStateFactory';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import { AiActionExecutor } from './AiActionExecutor';
import type { GameSettings, PlayerSlot } from '$lib/game/entities/gameTypes';
import type { AiAction } from './AiDecisionMaker';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('AiJailEscapeStrategies', () => {
    let gameState: any;
    let actions: AiAction[];

    beforeEach(() => {
        const settings: GameSettings = {
            planetsCostMultiple: 1,
            fixedLotteryPayout: 500,
            lotteryIncludesFees: true,
            hyperwarpPassingAmount: 200
        };
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'AI', defaultName: 'AI 1' },
            { slotIndex: 1, type: 'Set', defaultName: 'Human' }
        ];
        gameState = GalactopolyGameStateFactory.createInitialState('test-game', slots, settings, 'seed-1');
        actions = [];
    });

    describe('tryEscapeWithCard', () => {
        it('returns false when player has no get out of jail card', () => {
            gameState.putPlayerInJail(0);
            const result = AiJailEscapeStrategies.tryEscapeWithCard(gameState, 0, 'AI 1', actions);
            expect(result).toBe(false);
            expect(actions).toHaveLength(0);
        });

        it('returns true and releases when player has card', () => {
            gameState.putPlayerInJail(0);
            gameState.addGetOutOfJailCard(0);
            const result = AiJailEscapeStrategies.tryEscapeWithCard(gameState, 0, 'AI 1', actions);
            expect(result).toBe(true);
            expect(gameState.isPlayerInJail(0)).toBe(false);
            expect(actions.some(a => a.message?.includes('Get Out of Jail Free') || a.message?.includes('card'))).toBe(true);
        });
    });

    describe('tryEscapeWithFine', () => {
        it('returns false when not on last turn and not forced', () => {
            gameState.putPlayerInJail(0);
            const jailStatus = gameState.getJailStatus(0);
            if (jailStatus) jailStatus.turns = 0;
            gameState.addCredits(0, GALACTOPOLY_CONSTANTS.JAIL_FINE);
            const result = AiJailEscapeStrategies.tryEscapeWithFine(
                gameState,
                0,
                'AI 1',
                0,
                actions,
                false
            );
            expect(result).toBe(false);
        });

        it('returns true and releases when on last turn and can afford', () => {
            gameState.putPlayerInJail(0);
            const jailStatus = gameState.getJailStatus(0);
            if (jailStatus) jailStatus.turns = GALACTOPOLY_CONSTANTS.MAX_JAIL_TURNS - 1;
            gameState.addCredits(0, GALACTOPOLY_CONSTANTS.JAIL_FINE);
            const result = AiJailEscapeStrategies.tryEscapeWithFine(
                gameState,
                0,
                'AI 1',
                GALACTOPOLY_CONSTANTS.MAX_JAIL_TURNS - 1,
                actions,
                false
            );
            expect(result).toBe(true);
            expect(gameState.isPlayerInJail(0)).toBe(false);
            expect(actions.some(a => a.message?.includes('pays'))).toBe(true);
        });

        it('returns false when on last turn but cannot afford and not forced', () => {
            gameState.putPlayerInJail(0);
            const jailStatus = gameState.getJailStatus(0);
            if (jailStatus) jailStatus.turns = GALACTOPOLY_CONSTANTS.MAX_JAIL_TURNS - 1;
            gameState.subtractCredits(0, gameState.getPlayerCredits(0) - 10);
            const result = AiJailEscapeStrategies.tryEscapeWithFine(
                gameState,
                0,
                'AI 1',
                GALACTOPOLY_CONSTANTS.MAX_JAIL_TURNS - 1,
                actions,
                false
            );
            expect(result).toBe(false);
        });
    });

    describe('handleFailedDoublesRoll', () => {
        it('increments jail turns and sets hasRolled', () => {
            gameState.putPlayerInJail(0);
            const jailStatus = gameState.getJailStatus(0);
            const turnsBefore = jailStatus?.turns ?? 0;

            AiJailEscapeStrategies.handleFailedDoublesRoll(gameState, 0, 'AI 1', actions);

            expect(gameState.getJailStatus(0)?.turns).toBe(turnsBefore + 1);
            expect(gameState.state.hasRolled).toBe(true);
            expect(gameState.state.doublesCount).toBe(0);
            expect(actions.some(a => a.message?.includes('remains') || a.message?.includes('prison'))).toBe(true);
        });
    });
});

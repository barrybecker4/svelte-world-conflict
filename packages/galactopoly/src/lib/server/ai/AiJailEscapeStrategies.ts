/**
 * AI Jail Escape Strategies
 * Handles different strategies for AI players to escape from jail
 */
import type { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { DiceRoller } from '#lib/game/mechanics/DiceRoller.js';
import { GALACTOPOLY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { AiAction } from './AiDecisionMaker';
import { AiActionExecutor } from './AiActionExecutor';
import { AiMovementReplayHandler } from './AiMovementReplayHandler';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { wouldPassHyperwarp } from '#lib/game/constants/movementOrder.js';
import type { JailTurnResult } from './AiJailHandler';
import { TurnManager } from '#lib/game/mechanics/TurnManager.js';
import { formatPlayerNameForLog } from '#lib/utils/logMessageUtils.js';

export class AiJailEscapeStrategies {
    /**
     * Try to escape jail using a Get Out of Jail Free card
     */
    static tryEscapeWithCard(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        actions: AiAction[]
    ): boolean {
        const hasJailCard = gameState.getGetOutOfJailCards(playerSlot) > 0;
        if (!hasJailCard) return false;

        const used = gameState.useGetOutOfJailCard(playerSlot);
        if (used) {
            gameState.releaseFromJail(playerSlot);
            actions.push({
                type: 'none',
                message: `${formatPlayerNameForLog(playerName, playerSlot)} uses a Get Out of Jail Free card`
            });
            return true;
        }
        return false;
    }

    /**
     * Try to escape jail by paying a fine (on last turn or after max turns)
     * If player can't afford, tries to liquidate assets to raise the money
     * @param gameState
     * @param playerSlot
     * @param playerName
     * @param jailTurns
     * @param actions
     * @param forcePayment - If true, forces payment even if the player can't afford it.
     *      (will liquidate or cause a bankruptcy)
     */
    static tryEscapeWithFine(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        jailTurns: number,
        actions: AiAction[],
        forcePayment: boolean = false
    ): boolean {
        // Pay on the turn before max (voluntary) or at/after max (forced)
        const isLastTurn = jailTurns >= GALACTOPOLY_CONSTANTS.MAX_JAIL_TURNS - 1;
        const isForced = jailTurns >= GALACTOPOLY_CONSTANTS.MAX_JAIL_TURNS;
        if (!isLastTurn && !isForced && !forcePayment) return false;

        // On the last allowed jail turn or if forced, must pay or liquidate assets
        let canAffordFine = gameState.canAfford(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE);

        // On last voluntary turn, if can't afford don't pay - let caller try doubles
        if (isLastTurn && !isForced && !forcePayment && !canAffordFine) {
            return false;
        }

        // If can't afford and we're forced or at max turns, try to liquidate assets
        if (!canAffordFine && (isForced || forcePayment)) {
            const totalRaised = AiActionExecutor.liquidateAssets(
                gameState,
                playerSlot,
                GALACTOPOLY_CONSTANTS.JAIL_FINE,
                actions,
                playerName
            );
            canAffordFine = gameState.canAfford(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE);

            // If still can't afford after liquidation, player goes bankrupt
            if (!canAffordFine) {
                // Player has no assets to sell - they go bankrupt
                TurnManager.eliminatePlayer(gameState, playerSlot);
                actions.push({
                    type: 'none',
                    message: `${formatPlayerNameForLog(playerName, playerSlot)} cannot pay the jail fine and has no assets to sell. They go bankrupt.`
                });
                return true; // Turn ended (player eliminated)
            }
        }

        // Pay the fine and get out of jail
        gameState.subtractCredits(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE);
        gameState.releaseFromJail(playerSlot);
        actions.push({
            type: 'none',
            message: `${formatPlayerNameForLog(playerName, playerSlot)} pays ${GALACTOPOLY_CONSTANTS.JAIL_FINE} credits to get out of prison`
        });
        return true;
    }

    /**
     * Handle failed doubles roll attempt
     * If player has been in jail for 3 turns, force payment or liquidation
     */
    static handleFailedDoublesRoll(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        actions: AiAction[]
    ): void {
        const jailStatusBefore = gameState.getJailStatus(playerSlot);
        const jailTurnsBefore = jailStatusBefore?.turns ?? 0;

        gameState.incrementJailTurns(playerSlot);
        gameState.state.doublesCount = 0;
        gameState.state.hasRolled = true; // Turn consumed by jail attempt

        const jailStatus = gameState.getJailStatus(playerSlot);

        // If we've now reached MAX_JAIL_TURNS (after incrementing), must pay or liquidate assets
        if (jailStatus && jailStatus.turns >= GALACTOPOLY_CONSTANTS.MAX_JAIL_TURNS) {
            // Try to escape with fine (which will liquidate assets if needed)
            // Pass the turns count after incrementing and force payment
            const escaped = this.tryEscapeWithFine(gameState, playerSlot, playerName, jailStatus.turns, actions, true);
            if (escaped) {
                // Player got out (either paid or went bankrupt)
                return;
            }
        }

        actions.push({
            type: 'none',
            message: `${playerName} doesn't roll doubles and remains in prison`
        });
    }

    /**
     * Handle movement after escaping jail with doubles
     */
    private static async handleMovementAfterDoublesEscape(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        rollStartPosition: number,
        roll: { die1: number; die2: number; total: number },
        actions: AiAction[]
    ): Promise<{
        newPosition: number;
        isDiagonal: boolean;
        passedHyperwarp: boolean;
        goToPrisonPosition: number | null;
    }> {
        let newPosition = rollStartPosition;
        let isDiagonal = false;
        let passedHyperwarp = false;
        let goToPrisonPosition: number | null = null;

        if (wouldPassHyperwarp(rollStartPosition, roll.total)) {
            passedHyperwarp = true;
            actions.push({
                type: 'none',
                message: `${playerName} passes Hyperwarp and collects ${gameState.state.settings.hyperwarpPassingAmount} credits`
            });
        }

        newPosition = gameState.movePlayer(playerSlot, roll.total);

        // Handle "go to prison" space
        const space = gameState.getBoardSpaceAtPosition(newPosition);
        if (space?.type === 'go-to-prison') {
            // Store the "go to prison" position before we move to prison
            goToPrisonPosition = newPosition; // Position 30 (go to prison space)
            const result = AiActionExecutor.handleGoToPrisonSpace(gameState, playerSlot, playerName, actions);
            newPosition = result.newPosition;
            isDiagonal = result.isDiagonal;
        } else {
            await AiActionExecutor.handleNormalLanding(
                gameState,
                playerSlot,
                playerName,
                newPosition,
                roll.total,
                passedHyperwarp,
                actions
            );
        }

        return { newPosition, isDiagonal, passedHyperwarp, goToPrisonPosition };
    }

    /**
     * Attempt to escape jail by rolling doubles
     */
    static async attemptDoublesRoll(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        gameId: string,
        gameStorage: GameStorage,
        actions: AiAction[]
    ): Promise<JailTurnResult | null> {
        const roll = DiceRoller.roll(gameState);
        gameState.state.lastDiceRoll = roll;

        actions.push({
            type: 'none',
            message: `${playerName} tries to roll doubles to escape: ${roll.die1} and ${roll.die2} (total: ${roll.total})`
        });

        if (!roll.isDoubles) {
            this.handleFailedDoublesRoll(gameState, playerSlot, playerName, actions);
            await AiActionExecutor.persistAndNotify(gameState, gameId, gameStorage);

            return {
                stillInJail: true,
                turnEnded: true,
                gameState
            };
        }

        // Rolled doubles: release and move using this roll, then end turn.
        gameState.releaseFromJail(playerSlot);
        gameState.state.doublesCount = 0;

        actions.push({
            type: 'none',
            message: `${playerName} rolls doubles and escapes prison!`
        });

        const rollStartPosition = gameState.getPlayerPosition(playerSlot);
        const { newPosition, isDiagonal, goToPrisonPosition } = await this.handleMovementAfterDoublesEscape(
            gameState,
            playerSlot,
            playerName,
            rollStartPosition,
            roll,
            actions
        );

        // Create movement replay(s) for this roll
        // When landing on "go to prison", create two replays:
        // 1. Stepwise movement from starting position to "go to prison" space (position 30)
        // 2. Diagonal movement from "go to prison" to prison (position 0)
        if (isDiagonal && goToPrisonPosition !== null) {
            AiMovementReplayHandler.createGoToPrisonMovementReplays(
                gameState,
                gameId,
                playerSlot,
                rollStartPosition,
                goToPrisonPosition,
                roll
            );
        } else {
            // Normal movement replay
            AiMovementReplayHandler.createAndStoreMovementReplay(
                gameState,
                gameId,
                playerSlot,
                rollStartPosition,
                newPosition,
                roll,
                isDiagonal
            );
        }

        gameState.state.hasRolled = true;
        // Movement replays are already stored; processAiTurns broadcasts them with
        // presentation. A bare persistAndNotify here would jump the token to the
        // destination before the animated replay runs.

        return {
            stillInJail: gameState.isPlayerInJail(playerSlot),
            turnEnded: true,
            gameState
        };
    }
}

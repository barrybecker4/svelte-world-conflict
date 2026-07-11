/**
 * AI Turn Processor
 * Handles complete AI player turns
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { DiceRoller } from '$lib/game/mechanics/DiceRoller';
import type { AiAction } from './AiDecisionMaker';
import { AiJailHandler } from './AiJailHandler';
import { AiActionExecutor } from './AiActionExecutor';
import { AiMovementReplayHandler } from './AiMovementReplayHandler';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { wouldPassHyperwarp } from '$lib/game/constants/movementOrder';
import { logger } from 'multiplayer-framework/shared';
import { TradeManager } from '$lib/game/mechanics/TradeManager';
import { AiDecisionMaker, type AiDifficulty } from './AiDecisionMaker';
import { AiBuildingStrategy } from './AiBuildingStrategy';
import { AiTradeProposal, type TradeCandidate } from './AiTradeProposal';
import { getPropertyByAnyType } from '$lib/game/mechanics/propertyUtils';
import { formatCredits } from '$lib/utils/formatUtils';
import { formatPlayerNameForLog } from '$lib/utils/logMessageUtils';
import { formatRollDiceMessage, formatHyperwarpPassMessage } from '$lib/game/utils/movementLogEvents';
import { calculateExpectedAnimationDuration } from './aiTurnProcessingUtils';

export interface AiTurnResult {
    success: boolean;
    actions: AiAction[];
    gameState: GalactopolyGameState;
    error?: string;
}

interface RollResult {
    newPosition: number;
    isDiagonal: boolean;
    passedHyperwarp: boolean;
    goToPrisonPosition: number | null;
    turnEnded: boolean;
}

export class AiTurnProcessor {
    /**
     * Handle triple doubles scenario - sends player to jail
     */
    private static handleTripleDoubles(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        actions: AiAction[]
    ): RollResult {
        gameState.putPlayerInJail(playerSlot);
        gameState.state.doublesCount = 0;
        const newPosition = 0;
        gameState.setPlayerPosition(playerSlot, newPosition);
        gameState.state.hasRolled = true; // Turn ends after 3 doubles
        actions.push({
            type: 'none',
            message: `${formatPlayerNameForLog(playerName, playerSlot)} rolled three doubles and goes to Interstellar Prison`
        });
        return {
            newPosition,
            isDiagonal: true, // Diagonal move to prison
            passedHyperwarp: false,
            goToPrisonPosition: null,
            turnEnded: true
        };
    }

    /**
     * Process a single roll: movement, landing, and turn continuation logic
     */
    private static async processRollAndMovement(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        rollStartPosition: number,
        roll: { die1: number; die2: number; total: number; isDoubles: boolean },
        actions: AiAction[]
    ): Promise<RollResult> {
        let newPosition = rollStartPosition;
        let isDiagonal = false;
        let passedHyperwarp = false;
        let goToPrisonPosition: number | null = null;
        let turnEnded = false;

        // Check if player will pass Hyperwarp
        if (wouldPassHyperwarp(rollStartPosition, roll.total)) {
            passedHyperwarp = true;
            actions.push({
                type: 'hyperwarp-pass',
                message: formatHyperwarpPassMessage(
                    playerName,
                    playerSlot,
                    gameState.state.settings.hyperwarpPassingAmount
                )
            });
        }

        // Move player
        newPosition = gameState.movePlayer(playerSlot, roll.total);

        // Handle "go to prison" space
        const space = gameState.getBoardSpaceAtPosition(newPosition);
        if (space?.type === 'go-to-prison') {
            // Store the "go to prison" position before we move to prison
            goToPrisonPosition = newPosition; // Position 30 (go to prison space)
            const result = AiActionExecutor.handleGoToPrisonSpace(gameState, playerSlot, playerName, actions);
            isDiagonal = result.isDiagonal;
            newPosition = result.newPosition;
            gameState.state.hasRolled = true; // Turn ends immediately when going to jail
            turnEnded = true;
        } else {
            // Handle landing on space
            await AiActionExecutor.handleNormalLanding(
                gameState,
                playerSlot,
                playerName,
                newPosition,
                roll.total,
                passedHyperwarp,
                actions
            );

            if (gameState.isPlayerEliminated(playerSlot) || gameState.isGameComplete()) {
                gameState.state.hasRolled = true;
                turnEnded = true;
            } else if (gameState.isPlayerInJail(playerSlot)) {
                gameState.state.hasRolled = true;
                gameState.state.doublesCount = 0; // Reset doubles count so turn can end
                turnEnded = true;
                actions.push({
                    type: 'none',
                    message: `${formatPlayerNameForLog(playerName, playerSlot)} was sent to Interstellar Prison and the turn ends`
                });
            } else {
                // Check if we should continue rolling
                turnEnded = !this.shouldContinueTurn(gameState, playerSlot, roll, playerName, actions);
            }
        }

        return {
            newPosition,
            isDiagonal,
            passedHyperwarp,
            goToPrisonPosition,
            turnEnded
        };
    }

    /**
     * Determine if the turn should continue based on doubles
     */
    private static shouldContinueTurn(
        gameState: GalactopolyGameState,
        playerSlot: number,
        roll: { isDoubles: boolean },
        playerName: string,
        actions: AiAction[]
    ): boolean {
        // After checkTripleDoubles, doublesCount has been incremented if it was doubles
        // So if doublesCount is now 1 or 2, we can continue (it will become 2 or 3 on next roll)
        // If doublesCount is 3, we already handled triple doubles above
        if (roll.isDoubles && gameState.state.doublesCount < 3) {
            // Can roll again - don't set hasRolled, continue loop
            actions.push({
                type: 'none',
                message: `${formatPlayerNameForLog(playerName, playerSlot)} rolled doubles and gets another roll!`
            });
            return true;
        } else {
            // No doubles or already at 3 doubles - turn ends
            gameState.state.hasRolled = true;
            return false;
        }
    }

    /**
     * Create movement replay for a roll
     */
    private static createMovementReplay(
        gameState: GalactopolyGameState,
        gameId: string,
        playerSlot: number,
        rollStartPosition: number,
        newPosition: number,
        isDiagonal: boolean,
        goToPrisonPosition: number | null,
        roll: { die1: number; die2: number; total: number }
    ): void {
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
    }

    /**
     * Handle jail turn and return early if turn ended
     */
    private static async handleJailTurn(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        gameId: string,
        gameStorage: GameStorage,
        actions: AiAction[]
    ): Promise<{ gameState: GalactopolyGameState; shouldContinue: boolean }> {
        const jailResult = await AiJailHandler.processJailTurn(
            gameState,
            playerSlot,
            playerName,
            gameId,
            gameStorage,
            actions
        );
        gameState = jailResult.gameState;

        // If turn ended (still in jail or escaped and turn completed), return early
        if (jailResult.turnEnded || jailResult.stillInJail) {
            return { gameState, shouldContinue: false };
        }

        return { gameState, shouldContinue: true };
    }

    /**
     * Process the main roll loop for a turn
     */
    private static async processRollLoop(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        gameId: string,
        gameStorage: GameStorage,
        actions: AiAction[]
    ): Promise<void> {
        const initialPosition = gameState.getPlayerPosition(playerSlot);
        let currentPosition = initialPosition;
        let turnEnded = false;
        let rollCount = 0;
        const MAX_ROLLS_PER_TURN = 10; // Safety limit to prevent infinite loops

        // Loop to handle multiple rolls on doubles
        while (!turnEnded && rollCount < MAX_ROLLS_PER_TURN) {
            if (gameState.isPlayerEliminated(playerSlot) || gameState.isGameComplete()) {
                break;
            }

            rollCount++;

            // Roll dice
            const roll = DiceRoller.roll(gameState);
            gameState.state.lastDiceRoll = roll;

            actions.push({
                type: 'roll-dice',
                message: formatRollDiceMessage(playerName, playerSlot, roll)
            });

            const rollStartPosition = currentPosition;

            // Check for triple doubles (go to jail)
            // Note: checkTripleDoubles increments doublesCount before checking
            const isTripleDoubles = DiceRoller.checkTripleDoubles(gameState, roll.isDoubles);
            let rollResult: RollResult;

            if (isTripleDoubles) {
                rollResult = this.handleTripleDoubles(gameState, playerSlot, playerName, actions);
            } else {
                rollResult = await this.processRollAndMovement(
                    gameState,
                    playerSlot,
                    playerName,
                    rollStartPosition,
                    roll,
                    actions
                );
            }

            currentPosition = rollResult.newPosition;
            turnEnded = rollResult.turnEnded;

            // Create movement replay for this roll
            const replayCountBefore = gameState.state.recentMovementReplays?.length ?? 0;
            this.createMovementReplay(
                gameState,
                gameId,
                playerSlot,
                rollStartPosition,
                rollResult.newPosition,
                rollResult.isDiagonal,
                rollResult.goToPrisonPosition,
                roll
            );

            if (gameState.isPlayerEliminated(playerSlot) || gameState.isGameComplete()) {
                break;
            }

            // After first doubles roll: push state + movement presentation so the client
            // animates the landing (not a bare position jump), then wait before rolling again.
            if (rollCount === 1 && roll.isDoubles && !rollResult.turnEnded) {
                const addedReplays = gameState.state.recentMovementReplays?.slice(replayCountBefore) ?? [];
                await AiActionExecutor.persistAndNotify(gameState, gameId, gameStorage, {
                    presentation: {
                        movementReplays: addedReplays.length > 0 ? addedReplays : undefined
                    }
                });
                const animationMs = calculateExpectedAnimationDuration(addedReplays);
                await new Promise(resolve => setTimeout(resolve, animationMs));
            }
        }

        // Safety check: ensure turn is marked as complete
        // This handles edge cases where the loop might exit without setting hasRolled
        if (!gameState.state.hasRolled) {
            logger.warn(`AI turn completed but hasRolled was not set for player ${playerSlot}, setting it now`);
            gameState.state.hasRolled = true;
        }

        // Safety check: if we hit the roll limit, log a warning
        if (rollCount >= MAX_ROLLS_PER_TURN) {
            logger.warn(`AI turn hit maximum roll limit (${MAX_ROLLS_PER_TURN}) for player ${playerSlot}`);
        }
    }

    /**
     * Process pending trade offers for AI player
     */
    private static async processPendingTrades(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        gameId: string,
        gameStorage: GameStorage,
        actions: AiAction[]
    ): Promise<GalactopolyGameState> {
        const pendingTrades = gameState.getPlayerTrades(playerSlot);

        // Find trades where this AI is the recipient
        const incomingTrades = pendingTrades.filter(t => t.recipientSlot === playerSlot && t.status === 'pending');

        for (const trade of incomingTrades) {
            const shouldAccept = AiDecisionMaker.shouldAcceptTrade(gameState, playerSlot, trade);

            if (shouldAccept) {
                // Accept the trade
                const result = TradeManager.acceptTrade(gameState, trade.id, playerSlot);
                if (result.success) {
                    actions.push({
                        type: 'trade-accept',
                        message: `${formatPlayerNameForLog(playerName, playerSlot)} accepts the trade offer`
                    });
                    // State will be saved and actions sent at the end of the turn
                }
            } else {
                // Reject the trade
                const result = TradeManager.rejectTrade(gameState, trade.id, playerSlot);
                if (result.success) {
                    const rejectionReason = AiDecisionMaker.getTradeRejectionReason(gameState, playerSlot, trade);
                    // Format rejection reason for UI display (remove "AI (difficulty) rejecting trade:" prefix)
                    const reasonForUI = rejectionReason.replace(/^AI \([^)]+\) rejecting trade: /, '');
                    actions.push({
                        type: 'trade-reject',
                        message: `${formatPlayerNameForLog(playerName, playerSlot)} rejects the trade offer. ${reasonForUI}`
                    });
                    // State will be saved and actions sent at the end of the turn
                }
            }
        }

        return gameState;
    }

    /**
     * Format trade details into a readable message
     */
    private static formatTradeProposalMessage(
        initiatorName: string,
        initiatorSlot: number,
        recipientName: string,
        recipientSlot: number,
        initiatorProperties: number[],
        recipientProperties: number[],
        initiatorMoney: number,
        recipientMoney: number
    ): string {
        const getPropertyName = (propertyId: number): string => {
            const property = getPropertyByAnyType(propertyId);
            return property?.name || 'property';
        };

        const initiatorProps = initiatorProperties.map(getPropertyName).join(', ') || 'nothing';
        const recipientProps = recipientProperties.map(getPropertyName).join(', ') || 'nothing';

        const parts: string[] = [];

        // What AI is giving
        const givingParts: string[] = [];
        if (initiatorProps !== 'nothing') {
            givingParts.push(initiatorProps);
        }
        if (initiatorMoney > 0) {
            givingParts.push(formatCredits(initiatorMoney));
        }
        if (givingParts.length > 0) {
            parts.push(givingParts.join(' and '));
        } else {
            parts.push('nothing');
        }

        // What AI is receiving
        const receivingParts: string[] = [];
        if (recipientProps !== 'nothing') {
            receivingParts.push(recipientProps);
        }
        if (recipientMoney > 0) {
            receivingParts.push(formatCredits(recipientMoney));
        }
        if (receivingParts.length > 0) {
            parts.push(receivingParts.join(' and '));
        } else {
            parts.push('nothing');
        }

        return `${formatPlayerNameForLog(initiatorName, initiatorSlot)} proposes a trade to ${formatPlayerNameForLog(recipientName, recipientSlot)}: ${parts[0]} for ${parts[1]}`;
    }

    /**
     * Select the best trade candidate based on difficulty
     */
    private static selectBestTradeCandidate(
        candidates: TradeCandidate[],
        difficulty: AiDifficulty
    ): TradeCandidate | null {
        if (candidates.length === 0) {
            return null;
        }

        if (difficulty === 'medium') {
            // Pick a trade that's most balanced (closest to 0 difference)
            return candidates.reduce((best, current) => {
                const bestDiff = Math.abs(best.aiValue - best.recipientValue);
                const currentDiff = Math.abs(current.aiValue - current.recipientValue);
                return currentDiff < bestDiff ? current : best;
            });
        } else if (difficulty === 'hard') {
            // Pick a trade with good value for AI (but within 0-40% range)
            return candidates.reduce((best, current) => {
                return current.aiValue > best.aiValue ? current : best;
            });
        }

        return null;
    }

    /**
     * Handle AI recipient's response to a trade offer
     */
    private static handleAiRecipientResponse(
        gameState: GalactopolyGameState,
        recipientSlot: number,
        recipientName: string,
        tradeOffer: any,
        actions: AiAction[]
    ): void {
        const shouldAccept = AiDecisionMaker.shouldAcceptTrade(gameState, recipientSlot, tradeOffer);

        if (shouldAccept) {
            const acceptResult = TradeManager.acceptTrade(gameState, tradeOffer.id, recipientSlot);
            if (acceptResult.success) {
                actions.push({
                    type: 'trade-accept',
                    message: `${formatPlayerNameForLog(recipientName, recipientSlot)} accepts the trade offer`
                });
            }
        } else {
            const rejectResult = TradeManager.rejectTrade(gameState, tradeOffer.id, recipientSlot);
            if (rejectResult.success) {
                const rejectionReason = AiDecisionMaker.getTradeRejectionReason(gameState, recipientSlot, tradeOffer);
                const reasonForUI = rejectionReason.replace(/^AI \([^)]+\) rejecting trade: /, '');
                actions.push({
                    type: 'trade-reject',
                    message: `${formatPlayerNameForLog(recipientName, recipientSlot)} rejects the trade offer. ${reasonForUI}`
                });
            }
        }
    }

    /**
     * Process trade proposals for AI player
     */
    private static async processTradeProposals(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        difficulty: AiDifficulty,
        gameId: string,
        gameStorage: GameStorage,
        actions: AiAction[]
    ): Promise<GalactopolyGameState> {
        // Easy AI never proposes trades
        if (difficulty === 'easy') {
            return gameState;
        }

        // Find beneficial trades
        const candidates = AiTradeProposal.findBeneficialTrades(gameState, playerSlot, difficulty);

        if (candidates.length === 0) {
            return gameState;
        }

        // Check if AI should propose a trade based on probability
        if (!AiTradeProposal.shouldProposeTrade(difficulty, true)) {
            return gameState;
        }

        // Select the best trade candidate
        const bestCandidate = this.selectBestTradeCandidate(candidates, difficulty);
        if (!bestCandidate) {
            return gameState;
        }

        // Propose the trade
        const result = AiTradeProposal.proposeTrade(gameState, playerSlot, bestCandidate);

        if (result.success && result.tradeOffer) {
            const recipient = gameState.getPlayerBySlot(bestCandidate.recipientSlot);
            if (recipient) {
                const tradeMessage = this.formatTradeProposalMessage(
                    playerName,
                    playerSlot,
                    recipient.name,
                    bestCandidate.recipientSlot,
                    bestCandidate.initiatorProperties,
                    bestCandidate.recipientProperties,
                    bestCandidate.initiatorMoney,
                    bestCandidate.recipientMoney
                );
                actions.push({
                    type: 'trade-offer',
                    message: tradeMessage
                });

                // If recipient is an AI, immediately process their response
                if (recipient.isAI) {
                    this.handleAiRecipientResponse(
                        gameState,
                        bestCandidate.recipientSlot,
                        recipient.name,
                        result.tradeOffer,
                        actions
                    );
                }
            }
        }

        return gameState;
    }

    /**
     * Process a complete AI turn
     */
    static async processAiTurn(
        gameState: GalactopolyGameState,
        playerSlot: number,
        gameId: string,
        gameStorage: GameStorage
    ): Promise<AiTurnResult> {
        const actions: AiAction[] = [];
        const player = gameState.getPlayerBySlot(playerSlot);

        if (!player) {
            return {
                success: false,
                actions: [],
                gameState,
                error: 'Player not found'
            };
        }

        // Process any pending trade offers first
        gameState = await this.processPendingTrades(gameState, playerSlot, player.name, gameId, gameStorage, actions);

        // Handle jail turn if player is in jail
        const jailResult = await this.handleJailTurn(gameState, playerSlot, player.name, gameId, gameStorage, actions);
        gameState = jailResult.gameState;

        // If jail turn ended, return early
        if (!jailResult.shouldContinue) {
            return {
                success: true,
                actions,
                gameState
            };
        }

        // Process the main roll loop
        await this.processRollLoop(gameState, playerSlot, player.name, gameId, gameStorage, actions);

        if (gameState.isGameComplete() || gameState.isPlayerEliminated(playerSlot)) {
            return {
                success: true,
                actions,
                gameState
            };
        }

        // Process building decisions after roll loop completes
        const difficulty = (player.difficulty || 'medium') as AiDifficulty;
        AiBuildingStrategy.processAiBuilding(gameState, playerSlot, player.name, difficulty, actions);

        // Process trade proposals after building decisions
        gameState = await this.processTradeProposals(
            gameState,
            playerSlot,
            player.name,
            difficulty,
            gameId,
            gameStorage,
            actions
        );

        // Do not persistAndNotify here: processAiTurns broadcasts with movement
        // presentation after advanceTurn. A bare snapshot would jump tokens to the
        // destination before the animated replay arrives.

        return {
            success: true,
            actions,
            gameState
        };
    }
}

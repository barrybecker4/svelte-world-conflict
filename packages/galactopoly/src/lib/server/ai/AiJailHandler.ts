/**
 * AI Jail Handler
 * Handles AI player turns when in jail
 */
import type { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import type { AiAction } from './AiDecisionMaker';
import { AiJailEscapeStrategies } from './AiJailEscapeStrategies';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { formatPlayerNameForLog } from '#lib/utils/logMessageUtils.js';

export interface JailTurnResult {
    stillInJail: boolean;
    turnEnded: boolean;
    gameState: GalactopolyGameState;
}

export class AiJailHandler {
    /**
     * Process a jail turn for an AI player
     * Returns whether the player is still in jail and whether the turn ended
     */
    static async processJailTurn(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        gameId: string,
        gameStorage: GameStorage,
        actions: AiAction[]
    ): Promise<JailTurnResult> {
        // Check if player is in jail
        if (!gameState.isPlayerInJail(playerSlot)) {
            return {
                stillInJail: false,
                turnEnded: false,
                gameState
            };
        }

        actions.push({
            type: 'none',
            message: `${formatPlayerNameForLog(playerName, playerSlot)} is in Interstellar Prison`
        });
        actions.push({
            type: 'none',
            message: `${formatPlayerNameForLog(playerName, playerSlot)} tries to get out of prison`
        });

        const jailTurns = gameState.getJailStatus(playerSlot)?.turns ?? 0;

        // Prefer using a card if available (fast path)
        if (AiJailEscapeStrategies.tryEscapeWithCard(gameState, playerSlot, playerName, actions)) {
            return {
                stillInJail: false,
                turnEnded: false,
                gameState
            };
        }

        // Try paying fine on last turn
        if (AiJailEscapeStrategies.tryEscapeWithFine(gameState, playerSlot, playerName, jailTurns, actions)) {
            return {
                stillInJail: false,
                turnEnded: false,
                gameState
            };
        }

        // If still in jail, attempt to roll doubles; if not doubles, the turn ends.
        if (gameState.isPlayerInJail(playerSlot)) {
            const result = await AiJailEscapeStrategies.attemptDoublesRoll(
                gameState,
                playerSlot,
                playerName,
                gameId,
                gameStorage,
                actions
            );
            if (result) {
                return result;
            }
        }

        // If we got out via card/fine, proceed with a normal turn below.
        return {
            stillInJail: false,
            turnEnded: false,
            gameState
        };
    }
}

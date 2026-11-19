/**
 * Helpers for creating new games (extracted from api/game/new route for testability)
 */

import { generatePlayerId } from '#lib/server/api-utils.js';
import { createInitialGameState, createInitialGameStateFromSlots } from '#lib/game/state/gameStateFactory.js';
import type {
    GameConfiguration,
    GameRecord,
    GameState,
    PendingGameConfiguration,
    PlayerRecord,
    PlayerSetup,
    PlayerSlot
} from '#lib/game/types.js';

/**
 * Create players from player slots
 */
export function createPlayersFromSlots(
    playerSlots: PlayerSlot[],
    playerName: string,
    creatorPlayerId: string
): PlayerRecord[] {
    const players: PlayerRecord[] = [];
    let creatorAdded = false;

    for (const slot of playerSlots) {
        if (slot.type === 'Set') {
            const name = !creatorAdded ? playerName.trim() : slot.name || `Player ${slot.slotIndex + 1}`;
            players.push({
                playerId: !creatorAdded ? creatorPlayerId : generatePlayerId(),
                name,
                isAI: false,
                joinedAt: Date.now(),
                slotIndex: slot.slotIndex
            });
            if (!creatorAdded) {
                creatorAdded = true;
            }
        } else if (slot.type === 'AI') {
            players.push({
                playerId: generatePlayerId(),
                name: slot.name || `AI ${slot.slotIndex + 1}`,
                isAI: true,
                joinedAt: Date.now(),
                slotIndex: slot.slotIndex
            });
        }
    }

    return players;
}

/**
 * Create game state if game is active (no open slots)
 */
export function createGameStateIfActive(
    gameStatus: 'PENDING' | 'ACTIVE',
    config: GameConfiguration,
    playerSlots: PlayerSlot[],
    players: PlayerRecord[],
    playerSetups: Map<number, PlayerSetup>,
    playerSetup: PlayerSetup,
    playerId: string
): GameState | null {
    if (gameStatus !== 'ACTIVE') {
        return null;
    }

    if (players.length > 1) {
        return createInitialGameStateFromSlots(
            config,
            playerSlots.filter(s => s.type !== 'Open'),
            players,
            playerSetups
        );
    }
    return createInitialGameState(config, playerSetup, playerId);
}

/**
 * Create game record for storage
 */
export function createGameRecord(
    gameId: string,
    gameStatus: 'PENDING' | 'ACTIVE',
    players: PlayerRecord[],
    gameState: GameState | null,
    playerSlots: PlayerSlot[],
    config: GameConfiguration,
    gameType: 'MULTIPLAYER' | 'AI',
    playerSetups: Map<number, PlayerSetup>
): GameRecord {
    const pendingConfiguration: PendingGameConfiguration = {
        playerSlots,
        settings: config
    };

    return {
        gameId,
        status: gameStatus,
        players,
        gameState,
        createdAt: Date.now(),
        lastUpdateAt: Date.now(),
        pendingConfiguration: gameStatus === 'PENDING' ? pendingConfiguration : undefined,
        gameType,
        playerSetups: gameStatus === 'PENDING' ? playerSetups : undefined
    };
}

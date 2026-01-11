/**
 * Shared utilities for game starting logic
 */

import type { PlayerSlot, PlayerRecord, PlayerSetup, GameRecord } from '$lib/game/types';
import { createInitialGameStateFromSlots } from '$lib/game/gameStateFactory';

/**
 * Convert player slots to active slots (filter out unfilled Open slots, convert filled Open to Set)
 */
export function convertSlotsToActive(
    playerSlots: PlayerSlot[],
    players: PlayerRecord[]
): PlayerSlot[] {
    return playerSlots
        .filter(s => s.type !== 'Open' || players.some(p => p.slotIndex === s.slotIndex))
        .map(s => {
            // Convert filled Open slots to Set type for game state creation
            if (s.type === 'Open' && players.some(p => p.slotIndex === s.slotIndex)) {
                const slotPlayer = players.find(p => p.slotIndex === s.slotIndex);
                return {
                    ...s,
                    type: 'Set' as const,
                    name: slotPlayer?.name || s.name
                };
            }
            return s;
        });
}

/**
 * Ensure all players have setups (fail fast if missing)
 * Throws error if any human player is missing a setup
 */
export function ensurePlayerSetups(
    players: PlayerRecord[],
    playerSetups: Map<number, PlayerSetup> | undefined,
    activeSlots: PlayerSlot[]
): Map<number, PlayerSetup> {
    const setups = playerSetups || new Map<number, PlayerSetup>();
    
    // Check all human players have setups (fail fast)
    for (const player of players) {
        if (!player.isAI && player.slotIndex !== undefined) {
            if (!setups.has(player.slotIndex)) {
                throw new Error(`Player setup missing for slot ${player.slotIndex} (player: ${player.name})`);
            }
        }
    }
    
    // For AI players, create setups from slot info if missing
    for (const player of players) {
        if (player.isAI && player.slotIndex !== undefined && !setups.has(player.slotIndex)) {
            const aiSlot = activeSlots.find(s => s.slotIndex === player.slotIndex && s.type === 'AI');
            setups.set(player.slotIndex, {
                companyName: player.name || aiSlot?.name || `AI Company ${player.slotIndex + 1}`,
                industry: 'ai_ml',
                location: 'san_francisco',
                startingTier: 'seed'
            });
        }
    }
    
    return setups;
}

/**
 * Determine if game should auto-start (all open slots filled and minimum players met)
 */
export function shouldAutoStartGame(game: GameRecord): boolean {
    if (game.status !== 'PENDING' || !game.pendingConfiguration) {
        return false;
    }
    
    const openSlots = game.pendingConfiguration.playerSlots.filter(s => s.type === 'Open');
    const filledOpenSlots = openSlots.filter(s => 
        game.players.some(p => p.slotIndex === s.slotIndex)
    );
    
    return filledOpenSlots.length === openSlots.length && game.players.length >= 2;
}

/**
 * Initialize game state and update game record for starting
 */
export function initializeGameForStart(
    game: GameRecord,
    activeSlots: PlayerSlot[],
    playerSetups: Map<number, PlayerSetup>
): void {
    if (!game.pendingConfiguration) {
        throw new Error('Game configuration not found');
    }
    
    if (activeSlots.length < 2) {
        throw new Error('At least 2 players are required to start the game');
    }
    
    // Create game state with only active slots (no unfilled open slots)
    const gameState = createInitialGameStateFromSlots(
        game.pendingConfiguration.settings,
        activeSlots,
        game.players,
        playerSetups
    );
    
    // Update game record
    game.status = 'ACTIVE';
    game.gameState = gameState;
    game.startedAt = Date.now();
    delete game.pendingConfiguration;
    delete game.playerSetups;
}

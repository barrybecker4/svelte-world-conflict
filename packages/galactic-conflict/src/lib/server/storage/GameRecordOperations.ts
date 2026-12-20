/**
 * Game Record Operations - Player management operations for game records
 */

import type { Player } from '#lib/game/entities/gameTypes.js';
import type { GameRecord } from './GameStorage';
import { logger } from 'multiplayer-framework/shared';

/**
 * Add a player to a pending game
 */
export async function addPlayerToGame(
    game: GameRecord,
    player: Player,
    slotIndex: number,
    saveGame: (game: GameRecord, expectedLastUpdateAt: number) => Promise<void>
): Promise<boolean> {
    if (game.status !== 'PENDING') {
        logger.warn(`Cannot add player to game ${game.gameId}: game not pending`);
        return false;
    }

    if (!game.pendingConfiguration?.playerSlots) {
        logger.warn(`Cannot add player to game ${game.gameId}: no pending configuration`);
        return false;
    }

    // Find the slot and verify it's open
    const slot = game.pendingConfiguration.playerSlots.find(s => s.slotIndex === slotIndex);
    if (!slot || slot.type !== 'Open') {
        logger.warn(`Cannot add player to slot ${slotIndex}: slot not found or not open`);
        return false;
    }

    // Check if slot is already occupied by a player
    const existingPlayer = game.players.find(p => p.slotIndex === slotIndex);
    if (existingPlayer) {
        logger.warn(`Cannot add player to slot ${slotIndex}: slot already occupied by player ${existingPlayer.name}`);
        return false;
    }

    // Update slot to Set (human player)
    slot.type = 'Set';
    slot.name = player.name;
    if ('reservedFor' in slot) delete slot.reservedFor;

    // Add player to players array
    game.players.push(player);

    const versionAtLoad = game.lastUpdateAt;
    await saveGame(game, versionAtLoad);
    logger.debug(`Added player ${player.name} to game ${game.gameId} at slot ${slotIndex}`);

    return true;
}

/**
 * Remove a player from a pending game
 */
export async function removePlayerFromGame(
    game: GameRecord,
    slotIndex: number,
    saveGame: (game: GameRecord) => Promise<void>
): Promise<boolean> {
    if (game.status !== 'PENDING') {
        return false;
    }

    if (!game.pendingConfiguration?.playerSlots) {
        return false;
    }

    // Find the slot
    const slot = game.pendingConfiguration.playerSlots.find(s => s.slotIndex === slotIndex);
    if (!slot || slot.type !== 'Set') {
        return false;
    }

    // Reset slot to Open
    slot.type = 'Open';
    delete slot.name;
    if ('customName' in slot) delete slot.customName;
    if ('reservedFor' in slot) delete slot.reservedFor;

    // Remove player from players array
    game.players = game.players.filter(p => p.slotIndex !== slotIndex);
    if (game.rematchArrivedSlots) game.rematchArrivedSlots = game.rematchArrivedSlots.filter(i => i !== slotIndex);

    await saveGame(game);
    return true;
}

/**
 * Check if all slots are filled and game can start
 */
export function canGameStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') {
        return false;
    }

    if (!game.pendingConfiguration?.playerSlots) {
        return false;
    }

    return game.pendingConfiguration.playerSlots.every(slot =>
        slot.type === 'AI' ||
        slot.type === 'Disabled' ||
        slot.type === 'Off' ||
        (slot.type === 'Set' && game.players.some(player => player.slotIndex === slot.slotIndex && !player.isAI) &&
            (!game.rematchArrivedSlots || game.rematchArrivedSlots.includes(slot.slotIndex)))
    );
}

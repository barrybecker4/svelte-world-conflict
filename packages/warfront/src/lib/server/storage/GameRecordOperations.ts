/**
 * Game Record Operations - Player management operations for game records
 */

import type { Player } from '#lib/game/entities/gameTypes.js';
import type { GameRecord } from './GameStorage';
import { logger } from 'multiplayer-framework/shared';

export type AddPlayerResult = { ok: true } | { ok: false; error: string };

/**
 * Add a player to a pending game
 */
export async function addPlayerToGame(
    game: GameRecord,
    player: Player,
    slotIndex: number,
    saveGame: (game: GameRecord, expectedLastUpdateAt: number) => Promise<void>
): Promise<AddPlayerResult> {
    if (game.status !== 'PENDING') {
        logger.warn(`Cannot add player to game ${game.gameId}: game not pending`);
        return { ok: false, error: 'Game is not accepting new players' };
    }

    if (!game.pendingConfiguration?.playerSlots) {
        logger.warn(`Cannot add player to game ${game.gameId}: no pending configuration`);
        return { ok: false, error: 'Game is not configured for lobby join' };
    }

    const slot = game.pendingConfiguration.playerSlots.find(s => s.slotIndex === slotIndex);
    if (!slot) {
        logger.warn(`Cannot add player to slot ${slotIndex}: slot not found`);
        return { ok: false, error: 'Invalid slot' };
    }

    if (slot.type !== 'Open') {
        logger.warn(`Cannot add player to slot ${slotIndex}: slot type is ${slot.type}`);
        return { ok: false, error: 'Slot is not open for joining' };
    }

    const existingPlayer = game.players.find(p => p.slotIndex === slotIndex);
    if (existingPlayer) {
        logger.warn(`Cannot add player to slot ${slotIndex}: slot already occupied by player ${existingPlayer.name}`);
        return { ok: false, error: 'Slot is already taken' };
    }

    slot.type = 'Set';
    slot.name = player.name;

    game.players.push(player);

    const versionAtLoad = game.lastUpdateAt;
    await saveGame(game, versionAtLoad);
    logger.debug(`Added player ${player.name} to game ${game.gameId} at slot ${slotIndex}`);

    return { ok: true };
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

    // Remove player from players array
    game.players = game.players.filter(p => p.slotIndex !== slotIndex);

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

    // Check if any slots are still Open
    return !game.pendingConfiguration.playerSlots.some(slot => slot.type === 'Open');
}

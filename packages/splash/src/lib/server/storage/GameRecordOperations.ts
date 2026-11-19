import type { Player } from '#lib/game/entities/gameTypes.js';
import type { GameRecord } from './types';
import { logger } from 'multiplayer-framework/shared';

export type AddPlayerResult = { ok: true } | { ok: false; error: string };

export function validateJoinSlot(game: GameRecord, slotIndex: number): AddPlayerResult {
    if (game.status !== 'PENDING') {
        return { ok: false, error: 'Game is not accepting new players' };
    }

    const slots = game.pendingConfiguration?.playerSlots;
    if (!slots) {
        return { ok: false, error: 'Game is not configured for lobby join' };
    }

    const slot = slots.find(s => s.slotIndex === slotIndex);
    if (!slot) {
        return { ok: false, error: 'Invalid slot' };
    }
    if (slot.type !== 'Open') {
        return { ok: false, error: 'Slot is not open for joining' };
    }
    if (game.players.some(p => p.slotIndex === slotIndex)) {
        return { ok: false, error: 'Slot is already taken' };
    }

    return { ok: true };
}

export function applyPlayerJoin(game: GameRecord, player: Player, slotIndex: number): void {
    const slot = game.pendingConfiguration!.playerSlots.find(s => s.slotIndex === slotIndex)!;
    slot.type = 'Set';
    slot.name = player.name;
    game.players.push(player);
}

export function applyPlayerLeave(game: GameRecord, slotIndex: number): boolean {
    if (game.status !== 'PENDING' || !game.pendingConfiguration?.playerSlots) {
        return false;
    }

    const slot = game.pendingConfiguration.playerSlots.find(s => s.slotIndex === slotIndex);
    if (!slot || slot.type !== 'Set') {
        return false;
    }

    slot.type = 'Open';
    delete slot.name;
    game.players = game.players.filter(p => p.slotIndex !== slotIndex);
    return true;
}

export async function addPlayerToGame(
    game: GameRecord,
    player: Player,
    slotIndex: number,
    saveGame: (game: GameRecord, expectedLastUpdateAt: number) => Promise<void>
): Promise<AddPlayerResult> {
    const validation = validateJoinSlot(game, slotIndex);
    if (!validation.ok) {
        logger.warn(`Cannot add player to game ${game.gameId}: ${validation.error}`);
        return validation;
    }

    const versionAtLoad = game.lastUpdateAt;
    applyPlayerJoin(game, player, slotIndex);
    await saveGame(game, versionAtLoad);
    logger.debug(`Added player ${player.name} to game ${game.gameId} at slot ${slotIndex}`);
    return { ok: true };
}

export async function removePlayerFromGame(
    game: GameRecord,
    slotIndex: number,
    saveGame: (game: GameRecord, expectedLastUpdateAt: number) => Promise<void>
): Promise<boolean> {
    const versionAtLoad = game.lastUpdateAt;
    if (!applyPlayerLeave(game, slotIndex)) {
        return false;
    }
    await saveGame(game, versionAtLoad);
    return true;
}

export function canGameStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING' || !game.pendingConfiguration?.playerSlots) {
        return false;
    }
    return !game.pendingConfiguration.playerSlots.some(slot => slot.type === 'Open');
}

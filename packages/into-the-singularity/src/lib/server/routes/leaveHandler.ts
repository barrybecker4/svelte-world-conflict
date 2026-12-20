import { json } from '@sveltejs/kit';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifications.js';
import { logger } from 'multiplayer-framework/shared';
import type { GameRecord, PlayerRecord } from '#lib/game/types.js';

export type LeaveGameBody = {
    playerId: string;
    pendingOnly?: boolean;
};

export async function handleLeaveGame(body: LeaveGameBody, gameId: string, platform: App.Platform): Promise<Response> {
    const playerId = body.playerId;
    if (!playerId) {
        return json({ error: 'Player ID is required' }, { status: 400 });
    }

    const storage = GameStorage.create(platform);
    const game = await storage.getGame(gameId);
    if (!game) {
        return json({ error: 'Game not found' }, { status: 404 });
    }

    const player = game.players.find(candidate => candidate.playerId === playerId);
    if (!player) {
        return json({ error: 'Player not found in this game' }, { status: 404 });
    }

    if (game.status === 'ACTIVE') {
        if (body.pendingOnly) return json({ error: 'Game has already started' }, { status: 409 });
        // Treat leaving an active session as abandoning the whole game (no mid-game drop-in).
        await storage.deleteGame(gameId);
        logger.info(`Player ${player.name} left active game ${gameId} (recorded as abandoned)`);
        return json({
            success: true,
            message: 'Left game',
            gameDeleted: true
        });
    }

    if (game.status !== 'PENDING' || player.isAI) {
        return json({ error: 'Can only leave pending or active games' }, { status: 400 });
    }

    const remainingHumans = game.players.filter(candidate => !candidate.isAI && candidate.playerId !== playerId);
    if (remainingHumans.length === 0) {
        return deleteGameWhenAllLeft(storage, game);
    }

    return removePlayerAndNotify(storage, game, gameId, playerId, player);
}

async function deleteGameWhenAllLeft(storage: GameStorage, game: GameRecord): Promise<Response> {
    const { gameId } = game;
    await storage.deleteGame(gameId);
    await WebSocketNotifications.lobbyGameRemoved(gameId);
    await WebSocketNotifications.gameUpdate({ ...game, status: 'COMPLETED', players: [] });
    logger.info(`Deleted pending game ${gameId} - all humans left`);
    return json({
        success: true,
        message: 'Game deleted - all players left',
        gameDeleted: true
    });
}

async function removePlayerAndNotify(
    storage: GameStorage,
    game: GameRecord,
    gameId: string,
    playerId: string,
    player: PlayerRecord
): Promise<Response> {
    if (player.slotIndex !== undefined) {
        game.playerSetups?.delete(player.slotIndex);
        const slot = game.pendingConfiguration?.playerSlots.find(s => s.slotIndex === player.slotIndex);
        if (slot) {
            slot.type = 'Open';
            slot.name = '';
        }
    }
    const updatedPlayers = game.players.filter(candidate => candidate.playerId !== playerId);
    const updatedGame = {
        ...game,
        players: updatedPlayers,
        hostSlotIndex: updatedPlayers.find(p => !p.isAI)?.slotIndex,
        lastUpdateAt: Date.now()
    };
    await storage.saveGame(updatedGame, game.lastUpdateAt);
    logger.info(`Player ${player.name} left pending game ${gameId}`);
    await WebSocketNotifications.playerLeft(gameId, playerId, updatedGame);
    await WebSocketNotifications.lobbyGameUpdated(updatedGame);
    await WebSocketNotifications.gameUpdate(updatedGame);
    return json({
        success: true,
        message: `${player.name} left the game`,
        game: updatedGame
    });
}

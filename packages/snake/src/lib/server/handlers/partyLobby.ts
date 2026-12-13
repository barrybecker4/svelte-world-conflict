import { json } from '@sveltejs/kit';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import { createPlayer, generateGameId } from '#lib/server/api/index.js';
import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { buildPartyOpenSeatSlots, pickNewestJoinableLobby, logger } from 'multiplayer-framework/shared';
import { recordPlatformPlay } from 'multiplayer-framework/server';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import type { PlayerSlot, Player } from '#lib/game/entities/gameTypes.js';
import { clampGameSettings } from '#lib/game/settings/resolveSettings.js';
import { maxPlayersForGame } from '#lib/server/storage/maxPlayers.js';

export async function resolveQuickPlayLobby(options: {
    playerName: string;
    platform: App.Platform;
    creatorUserId: string | null;
}): Promise<Response> {
    const { playerName, platform, creatorUserId } = options;
    const gameStorage = GameStorage.create(platform);
    const openGames = await gameStorage.getOpenGames();
    const joinable = pickNewestJoinableLobby(
        openGames.map(g => ({
            gameId: g.gameId,
            createdAt: g.createdAt,
            playerCount: g.players.length,
            maxPlayers: maxPlayersForGame(g)
        }))
    );

    if (joinable) {
        return json({
            action: 'join' as const,
            gameId: joinable.gameId,
            message: 'Join existing open lobby'
        });
    }

    const seatCount = SNAKE_CONSTANTS.MAX_PLAYERS;
    const playerSlots = buildPartyOpenSeatSlots(seatCount, playerName) as PlayerSlot[];
    const players: Player[] = [createPlayer(playerName, 0, false, undefined, creatorUserId)];

    const gameRecord: GameRecord = {
        gameId: generateGameId(),
        status: 'PENDING',
        players,
        createdAt: Date.now(),
        lastUpdateAt: Date.now(),
        gameType: 'MULTIPLAYER',
        pendingConfiguration: {
            playerSlots,
            settings: clampGameSettings({})
        }
    };

    await gameStorage.assignRoomCode(gameRecord);
    await gameStorage.saveGame(gameRecord);
    void recordPlatformPlay(platform.env?.AUTH_KV, creatorUserId, 'snake', 'started');

    try {
        await WebSocketNotifications.lobbyGameCreated(gameRecord);
    } catch (err) {
        logger.warn('Failed to notify lobby:', err);
    }

    return json({
        action: 'create' as const,
        gameId: gameRecord.gameId,
        status: gameRecord.status,
        player: players[0],
        playerSlotIndex: 0,
        roomCode: gameRecord.roomCode,
        message: 'Created party lobby'
    });
}

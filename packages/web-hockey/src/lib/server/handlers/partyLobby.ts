import { json } from '@sveltejs/kit';
import { GameStorage, type GameRecord } from '#lib/server/storage/GameStorage.js';
import { createPlayer, generateGameId } from '#lib/server/api-utils.js';
import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { buildPartyOpenSeatSlots, pickNewestJoinableLobby, logger } from 'multiplayer-framework/shared';
import { recordPlatformPlay } from 'multiplayer-framework/server';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import type { PlayerSlot, GameSettings, Player } from '#lib/game/entities/gameTypes.js';

function maxPlayersForPending(game: GameRecord): number {
    const enabled = game.pendingConfiguration?.playerSlots?.filter(s => s.type !== 'Disabled') ?? [];
    if (enabled.length > 0) return Math.max(...enabled.map(s => s.slotIndex)) + 1;
    return Math.max(game.players.length, WEB_HOCKEY_CONSTANTS.MIN_PLAYERS);
}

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
            maxPlayers: maxPlayersForPending(g)
        }))
    );

    if (joinable) {
        return json({
            action: 'join' as const,
            gameId: joinable.gameId,
            message: 'Join existing open lobby'
        });
    }

    const seatCount = WEB_HOCKEY_CONSTANTS.MAX_PLAYERS;
    const playerSlots = buildPartyOpenSeatSlots(seatCount, playerName) as PlayerSlot[];
    const settings: GameSettings = {
        tableSize: seatCount,
        scoreTo: WEB_HOCKEY_CONSTANTS.DEFAULT_SCORE_TO,
        puckFriction: WEB_HOCKEY_CONSTANTS.DEFAULT_FRICTION
    };

    const players: Player[] = [createPlayer(playerName, 0, false)];
    if (creatorUserId) {
        players[0]!.userId = creatorUserId;
    }

    const gameRecord: GameRecord = {
        gameId: generateGameId(),
        status: 'PENDING',
        players,
        createdAt: Date.now(),
        lastUpdateAt: Date.now(),
        gameType: 'MULTIPLAYER',
        pendingConfiguration: {
            playerSlots,
            settings
        }
    };

    await gameStorage.assignRoomCode(gameRecord);
    await gameStorage.saveGame(gameRecord);
    void recordPlatformPlay(platform.env?.AUTH_KV, creatorUserId, 'web-hockey', 'started');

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

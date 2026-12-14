import { json } from '@sveltejs/kit';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { ApiError } from '#lib/server/api/index.js';
import { createGameRecord, type CreateGameRequest } from '#lib/server/gameCreation.js';
import { logger } from 'multiplayer-framework/shared';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { recordPlatformPlay, requirePlatform } from 'multiplayer-framework/server';

export async function createGameFromRequest(
    body: CreateGameRequest,
    platform: App.Platform | undefined,
    creatorUserId: string | null = null
): Promise<Response> {
    const { playerName } = body;

    if (!playerName?.trim()) {
        return json({ error: 'Player name is required' }, { status: 400 });
    }

    const trimmedName = playerName.trim();
    const gameRecord = createGameRecord({ ...body, playerName: trimmedName });
    if (creatorUserId) {
        const human = gameRecord.players.find(p => !p.isAI);
        if (human) human.userId = creatorUserId;
    }
    const plat = requirePlatform(platform);
    const gameStorage = GameStorage.create(plat);
    if (gameRecord.status === 'PENDING') {
        await gameStorage.assignRoomCode(gameRecord);
    }
    await gameStorage.saveGame(gameRecord);

    void recordPlatformPlay(plat.env?.AUTH_KV, creatorUserId, 'snake', 'started');

    if (gameRecord.status === 'PENDING') {
        try {
            await WebSocketNotifications.lobbyGameCreated(gameRecord);
        } catch (err) {
            logger.warn('Failed to notify lobby:', err);
        }
    }

    const creatorPlayer = gameRecord.players.find(p => p.name === trimmedName && !p.isAI);
    if (!creatorPlayer) {
        throw new ApiError('Creator player not found', 500);
    }

    return json({
        gameId: gameRecord.gameId,
        status: gameRecord.status,
        playMode: gameRecord.playMode,
        player: creatorPlayer,
        playerSlotIndex: creatorPlayer.slotIndex,
        roomCode: gameRecord.roomCode,
        message: `Game created successfully as ${gameRecord.status}`
    });
}

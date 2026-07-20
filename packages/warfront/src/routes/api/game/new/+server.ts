import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { createGameRecord, type CreateGameRequest } from '$lib/server/gameCreation';
import { logger } from 'multiplayer-framework/shared';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ request, platform }) => {
    try {
        const body = (await request.json()) as CreateGameRequest;
        const { playerName } = body;

        if (!playerName?.trim()) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const gameRecord = createGameRecord({ ...body, playerName: playerName.trim() });
        const gameStorage = GameStorage.create(requirePlatform(platform));
        await gameStorage.saveGame(gameRecord);

        if (gameRecord.status === 'PENDING') {
            try {
                await WebSocketNotifications.lobbyGameCreated(gameRecord);
            } catch (err) {
                logger.warn('Failed to notify lobby:', err);
            }
        }

        const creatorPlayer = gameRecord.players.find(p => p.name === playerName.trim() && !p.isAI);
        if (!creatorPlayer) {
            throw new Error('Creator player not found');
        }

        return json({
            gameId: gameRecord.gameId,
            status: gameRecord.status,
            player: creatorPlayer,
            playerSlotIndex: creatorPlayer.slotIndex,
            message: `Game created successfully as ${gameRecord.status}`
        });
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};

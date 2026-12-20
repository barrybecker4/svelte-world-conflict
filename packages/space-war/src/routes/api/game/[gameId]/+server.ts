import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { migrateSpaceWarState } from '#lib/game/simulation/shipPhysics.js';
import { requirePlatform } from 'multiplayer-framework/server';

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        const gameStorage = GameStorage.create(requirePlatform(platform));
        let gameRecord = await gameStorage.loadGame(params.gameId);

        if (!gameRecord) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (gameRecord.status === 'PENDING') {
            return json({
                status: 'PENDING',
                gameId: gameRecord.gameId,
                roomCode: gameRecord.roomCode,
                players: gameRecord.players,
                pendingConfiguration: gameRecord.pendingConfiguration,
                createdAt: gameRecord.createdAt,
                rematchArrivedSlots: gameRecord.rematchArrivedSlots
            });
        }

        if (gameRecord.status === 'ACTIVE' && gameRecord.playMode !== 'local') {
            await gameStorage.ensureRoomStarted(params.gameId);
            const refreshed = await gameStorage.loadGame(params.gameId, { preferRoom: true });
            if (refreshed?.gameState) {
                gameRecord = refreshed;
            }
        }

        if (gameRecord.gameState) {
            migrateSpaceWarState(gameRecord.gameState);
        }

        return json({
            status: gameRecord.status,
            gameId: gameRecord.gameId,
            gameState: gameRecord.gameState,
            playMode: gameRecord.playMode ?? 'room',
            rematchGameId: gameRecord.rematchGameId
        });
    } catch (error) {
        return handleApiError(error, 'loading game');
    }
};

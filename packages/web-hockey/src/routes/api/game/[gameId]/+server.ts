import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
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
                players: gameRecord.players,
                pendingConfiguration: gameRecord.pendingConfiguration,
                createdAt: gameRecord.createdAt,
                rematchArrivedSlots: gameRecord.rematchArrivedSlots,
                roomCode: gameRecord.roomCode
            });
        }

        // Prefer live room state so a mid-match reload restores the true score/phase
        // instead of a stale KV checkpoint (which looks like a frozen arena).
        if (gameRecord.status === 'ACTIVE' && gameRecord.playMode !== 'local') {
            await gameStorage.ensureRoomStarted(params.gameId);
            const refreshed = await gameStorage.loadGame(params.gameId, { preferRoom: true });
            if (refreshed?.gameState) {
                gameRecord = refreshed;
            }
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

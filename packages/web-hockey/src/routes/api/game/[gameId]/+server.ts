import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        const gameStorage = GameStorage.create(requirePlatform(platform));
        // Prefer KV first so a hung room/worker probe cannot block document load.
        let gameRecord = await gameStorage.loadGame(params.gameId, { preferKv: true });
        if (!gameRecord) {
            gameRecord = await gameStorage.loadGame(params.gameId);
        }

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

        if (gameRecord.status === 'ACTIVE' && gameRecord.playMode !== 'local') {
            // Fire-and-forget room wake — never block the page on room latency.
            void gameStorage.ensureRoomStarted(params.gameId).catch(() => {});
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

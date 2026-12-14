import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { parseRoomCode } from 'multiplayer-framework/shared';

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        const code = parseRoomCode(params.code ?? '');
        if (!code) {
            return json({ error: 'Invalid room code' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(requirePlatform(platform));
        const gameId = await gameStorage.resolveRoomCode(code);
        if (!gameId) {
            return json({ error: 'No open game found for that code' }, { status: 404 });
        }

        const game = await gameStorage.loadGame(gameId, { preferKv: true });
        if (!game || game.status !== 'PENDING') {
            return json({ error: 'That room is no longer accepting players' }, { status: 404 });
        }

        return json({ gameId, roomCode: game.roomCode ?? code });
    } catch (error) {
        return handleApiError(error, 'looking up room code');
    }
};

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';
import { handleApiError } from '$lib/server/api-utils';

export const GET: RequestHandler = async ({ platform }) => {
    try {
        const gameStorage = GameStorage.create(platform!);
        const games = await gameStorage.getOpenGames();
        return json({
            games: games.map(gameRecordToLobbySummary)
        });
    } catch (error) {
        return handleApiError(error, 'loading open games');
    }
};

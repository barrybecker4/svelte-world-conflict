import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { createNewGameRecord } from '$lib/game/initialState';
import { handleApiError, generateGameId } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { DEFAULT_MAX_PLAYERS, MAX_PLAYERS, PLAYER_COLORS } from '$lib/game/constants';
import { tryStartFromLobby } from '$lib/game/startFromLobby';
import { defaultScenarioId } from '$lib/game/scenarioBank';

function clamp(n: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, n));
}

export const POST: RequestHandler = async ({ request, platform }) => {
    try {
        const body = (await request.json()) as {
            playerName?: string;
            maxPlayers?: number;
            scenarioId?: string;
        };
        const playerName = (body.playerName ?? '').trim();
        if (!playerName) return json({ error: 'Player name is required' }, { status: 400 });

        const maxPlayers = clamp(
            typeof body.maxPlayers === 'number' ? body.maxPlayers : DEFAULT_MAX_PLAYERS,
            1,
            MAX_PLAYERS
        );
        const scenarioId = body.scenarioId?.trim() || defaultScenarioId;

        const gameId = generateGameId();
        const game = createNewGameRecord(gameId, playerName, maxPlayers, PLAYER_COLORS, scenarioId);
        const now = Date.now();
        if (maxPlayers === 1) {
            tryStartFromLobby(game, now);
        }

        const storage = GameStorage.create(platform!);
        await storage.saveGame(game);

        WebSocketNotifications.lobbyGameCreated().catch(() => {});
        if (game.status === 'ACTIVE') {
            await WebSocketNotifications.gameStarted(game);
            await WebSocketNotifications.gameUpdate(game);
        }

        return json({
            gameId,
            playerSlotIndex: 0,
            player: game.players[0],
            game,
            message: 'Game created'
        });
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { createInitialState } from '$lib/game/logic';
import type { GameRecord, Player } from '$lib/game/types';
import { generateGameId, handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { PLAYER_COLORS } from '$lib/game/constants';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ request, platform }) => {
    try {
        const body = (await request.json()) as { playerName?: string };
        const playerName = (body.playerName ?? '').trim();
        if (!playerName) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const gameId = generateGameId();
        const creator: Player = {
            slotIndex: 0,
            name: playerName,
            color: PLAYER_COLORS[0],
            isAI: false
        };
        const emptySlot: Player = {
            slotIndex: 1,
            name: '',
            color: PLAYER_COLORS[1],
            isAI: false
        };
        const now = Date.now();
        const game: GameRecord = {
            gameId,
            status: 'PENDING',
            players: [creator, emptySlot],
            tttState: createInitialState(gameId),
            createdAt: now,
            lastMoveAt: now,
            lastUpdateAt: now,
            currentPlayerSlot: 0
        };

        const storage = GameStorage.create(requirePlatform(platform));
        await storage.saveGame(game);

        WebSocketNotifications.lobbyGameCreated(game).catch(() => {});

        return json({
            gameId,
            playerSlotIndex: creator.slotIndex,
            player: creator,
            gameState: game.tttState,
            message: 'Game created'
        });
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};

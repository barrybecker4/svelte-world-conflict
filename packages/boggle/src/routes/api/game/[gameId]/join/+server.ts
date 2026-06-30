import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import type { Player } from '$lib/game/types';
import { validatePlayerNameNotDuplicate } from 'multiplayer-framework/shared';
import type { PlayerLike } from 'multiplayer-framework/shared';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { PLAYER_COLORS } from '$lib/game/constants';
import { redactGameForApi } from '$lib/game/redact';
import { activateGameFromLobby, isLobbyReadyToStart } from '$lib/game/startFromLobby';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerName?: string };
        const playerName = (body.playerName ?? '').trim();
        if (!playerName) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(gameId!);
        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }
        if (game.status !== 'PENDING') {
            return json({ error: 'Game has already started or ended' }, { status: 400 });
        }

        const validation = validatePlayerNameNotDuplicate(
            playerName,
            game.players.filter(p => p.name) as unknown as PlayerLike[]
        );
        if (!validation.valid) {
            return json({ error: validation.error }, { status: 400 });
        }

        const joinSlot = game.players.findIndex(p => !p.name);
        if (joinSlot < 0) {
            return json({ error: 'Game is full' }, { status: 400 });
        }

        const newPlayer: Player = {
            slotIndex: joinSlot,
            name: playerName,
            color: PLAYER_COLORS[joinSlot] ?? PLAYER_COLORS[0]!,
            isAI: false
        };
        const updatedPlayers = game.players.map(p => (p.slotIndex === joinSlot ? newPlayer : p));
        const updatedGame = {
            ...game,
            players: updatedPlayers
        };

        if (isLobbyReadyToStart(updatedGame)) {
            activateGameFromLobby(updatedGame, Date.now());
        }

        await storage.saveGame(updatedGame);
        await GameStatsService.create(platform!).recordPlayersSeen(updatedGame);

        if (updatedGame.status === 'ACTIVE') {
            await WebSocketNotifications.gameStarted(updatedGame);
            await WebSocketNotifications.gameUpdate(updatedGame);
            await WebSocketNotifications.lobbyGameRemoved(gameId!);
        } else {
            await WebSocketNotifications.lobbyGameUpdated(updatedGame);
        }

        return json({
            success: true,
            player: newPlayer,
            game: updatedGame.status === 'ACTIVE' ? redactGameForApi(updatedGame, joinSlot) : updatedGame
        });
    } catch (error) {
        return handleApiError(error, 'joining game');
    }
};

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { validatePlayerNameNotDuplicate, type PlayerLike } from 'multiplayer-framework/shared';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { PLAYER_COLORS } from '$lib/game/constants';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerName?: string };
        const playerName = (body.playerName ?? '').trim();
        if (!playerName) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(gameId);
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

        const joinSlot = game.players.findIndex(p => !p.name && !p.isAi);
        if (joinSlot < 0) {
            return json({ error: 'Game is full' }, { status: 400 });
        }

        const newPlayer = {
            id: game.players[joinSlot]!.id,
            slotIndex: joinSlot,
            name: playerName,
            color: PLAYER_COLORS[joinSlot] ?? PLAYER_COLORS[0]!,
            score: 0,
            cannotEarnUntil: null as null
        };
        const updatedPlayers = game.players.map(p => (p.slotIndex === joinSlot ? newPlayer : p));
        game.players = updatedPlayers;
        game.nomic.players = updatedPlayers;

        await storage.saveGame(game);
        await WebSocketNotifications.lobbyGameUpdated(game);

        return json({
            success: true,
            player: newPlayer,
            game,
            gameStarted: false
        });
    } catch (error) {
        return handleApiError(error, 'joining game');
    }
};

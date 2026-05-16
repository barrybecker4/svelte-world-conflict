import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { validatePlayerNameNotDuplicate } from 'multiplayer-framework/shared';
import { tryStartFromLobby } from '$lib/game/startFromLobby';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as { playerName?: string };
        const playerName = (body.playerName ?? '').trim();
        if (!playerName) return json({ error: 'Player name is required' }, { status: 400 });

        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'PENDING') return json({ error: 'Game already started' }, { status: 400 });

        const dup = validatePlayerNameNotDuplicate(playerName, game.players);
        if (!dup.valid) return json({ error: dup.error ?? 'Invalid name' }, { status: 400 });

        const slot = game.players.findIndex((p) => !p.name.trim());
        if (slot < 0) return json({ error: 'Game is full' }, { status: 400 });

        game.players[slot] = { ...game.players[slot], name: playerName };
        const started = tryStartFromLobby(game, Date.now());
        await storage.saveGame(game);

        if (started) {
            await WebSocketNotifications.gameStarted(game);
        }
        await WebSocketNotifications.gameUpdate(game);

        return json({
            playerSlotIndex: slot,
            player: game.players[slot],
            game,
            started
        });
    } catch (error) {
        return handleApiError(error, 'joining game');
    }
};

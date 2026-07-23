import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import type { Player_ } from '$lib/game/types';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { PLAYER_COLORS } from '$lib/game/constants';
import { requirePlatform } from 'multiplayer-framework/server';

// Not using createNamedSeatJoinHandler: storage has no loadLobbyGame / versioned save
// (lastMoveAt only), and the response includes gameStarted for clients.
export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerName?: string };
        const playerName = (body.playerName ?? '').trim();
        if (!playerName) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const game = await storage.loadGame(gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'PENDING') return json({ error: 'Game has already started or ended' }, { status: 400 });

        const joinSlot = game.players.findIndex(p => !p.name);
        if (joinSlot < 0) return json({ error: 'Game is full' }, { status: 400 });

        // Prevent duplicate names
        if (game.players.some(p => p.name.toLowerCase() === playerName.toLowerCase())) {
            return json({ error: 'Name already taken' }, { status: 400 });
        }

        const newPlayer: Player_ = {
            slotIndex: joinSlot,
            name: playerName,
            color: PLAYER_COLORS[joinSlot],
            isAI: false
        };
        const updatedPlayers = game.players.map(p => (p.slotIndex === joinSlot ? newPlayer : p));
        const updatedGame = { ...game, players: updatedPlayers, lastMoveAt: Date.now() };

        const allSlotsFilled = updatedGame.players.every(p => p.name);
        let finalGame = updatedGame;
        if (allSlotsFilled) {
            finalGame = { ...updatedGame, status: 'ACTIVE' as const };
            await storage.saveGame(finalGame);
        } else {
            await storage.saveGame(updatedGame);
        }

        await WebSocketNotifications.notifyLobbyRosterChange(finalGame, allSlotsFilled);

        return json({ success: true, player: newPlayer, game: finalGame, gameStarted: allSlotsFilled });
    } catch (error) {
        return handleApiError(error, 'joining game');
    }
};

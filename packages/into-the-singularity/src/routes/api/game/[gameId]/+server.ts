import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { getWinnerCompanyName } from '#lib/server/game/lifecycle/getWinnerCompanyName.js';
import { handleGameIdRoute } from '#lib/server/routes/gameRouteShell.js';

export const GET: RequestHandler = handleGameIdRoute('getting game', async ({ gameId, platform }) => {
    const storage = GameStorage.create(platform);
    const game = await storage.getGame(gameId);

    if (!game) {
        return json({ error: 'Game not found' }, { status: 404 });
    }

    if (game.status === 'ACTIVE') {
        void storage.ensureGameRoomStarted(game);
    }

    const winnerCompanyName = getWinnerCompanyName(game);

    return json({
        gameId: game.gameId,
        roomCode: game.roomCode,
        hostSlotIndex: game.players.find(p => !p.isAI)?.slotIndex,
        status: game.status,
        players: game.players,
        pendingConfiguration: game.pendingConfiguration,
        createdAt: game.createdAt,
        startedAt: game.startedAt,
        completedAt: game.completedAt,
        winnerCompanyId: game.winnerCompanyId,
        winnerCompanyName: winnerCompanyName ?? undefined,
        endReason: game.endReason,
        rematchGameId: game.rematchGameId,
        rematchArrivedSlots: game.rematchArrivedSlots
    });
});

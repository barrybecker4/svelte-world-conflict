import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { loadGame, saveGame } from '$lib/server/storage/GameStorage';
import { assignSlotClaim, activateGame, isLobbyReadyToStart } from '@mastery-quest/game-core/gameRecord';
import { notifySessionWorker } from '$lib/server/notify';
import type { PlayerRole } from '@mastery-quest/game-core/types';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    const { gameId } = params;
    const game = await loadGame(gameId, platform);
    if (!game) return json({ error: 'Game not found' }, { status: 404 });
    if (game.status !== 'PENDING') return json({ error: 'Game already started' }, { status: 400 });

    const body = (await request.json()) as {
        playerName?: string;
        slotIndex?: number;
        claimId?: string;
        role?: PlayerRole;
    };

    const playerName = body.playerName?.trim();
    if (!playerName) return json({ error: 'playerName required' }, { status: 400 });

    const studentSlots = Object.entries(game.playerRoles)
        .filter(([, role]) => role === 'student')
        .map(([s]) => Number(s))
        .sort((a, b) => a - b);

    let slot = body.slotIndex;
    if (slot == null) {
        slot = studentSlots.find((s) => !game.slotClaims?.[String(s)]) ?? -1;
    }
    if (slot < 0 || slot >= game.players.length) {
        return json({ error: 'No open slots available' }, { status: 400 });
    }
    if (game.playerRoles[String(slot)] !== 'student') {
        return json({ error: 'Invalid slot' }, { status: 400 });
    }
    if (game.slotClaims?.[String(slot)]) {
        return json({ error: 'Slot already taken' }, { status: 400 });
    }

    const claimId = body.claimId ?? crypto.randomUUID();
    game.players[slot] = { ...game.players[slot]!, name: playerName };
    assignSlotClaim(game, slot, claimId);

    let started = false;
    if (isLobbyReadyToStart(game)) {
        activateGame(game);
        started = true;
    }

    await saveGame(game, platform);

    const notifyType = started ? 'gameStarted' : 'gameUpdate';
    void notifySessionWorker(platform, gameId, { type: notifyType, gameState: game });

    return json({
        playerSlotIndex: slot,
        claimId,
        player: game.players[slot],
        game,
        started
    });
};

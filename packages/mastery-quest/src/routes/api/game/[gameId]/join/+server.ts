import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { loadGame, saveGame } from '$lib/server/storage/GameStorage';
import { assignSlotClaim, activateGame, isLobbyReadyToStart } from '@mastery-quest/game-core/gameRecord';
import { notifySessionWorker } from '$lib/server/notify';
import {
    findFirstUnclaimedStudentSlot,
    joinPendingGameWithRetry,
    validatePlayerNameLength
} from 'multiplayer-framework/shared';
import type { PlayerRole } from '@mastery-quest/game-core/types';

type JoinResult = {
    slot: number;
    claimId: string;
    started: boolean;
    game: NonNullable<Awaited<ReturnType<typeof loadGame>>>;
};

export const POST: RequestHandler = async ({ params, request, platform }) => {
    const { gameId } = params;

    const body = (await request.json()) as {
        playerName?: string;
        slotIndex?: number;
        claimId?: string;
        role?: PlayerRole;
    };

    const playerName = body.playerName?.trim() ?? '';
    const nameLength = validatePlayerNameLength(playerName);
    if (!nameLength.valid) return json({ error: nameLength.error }, { status: 400 });

    const joinOutcome = await joinPendingGameWithRetry<JoinResult>({
        gameId: gameId!,
        attempt: async () => {
            const game = await loadGame(gameId!, platform);
            if (!game) {
                return { outcome: 'fail', error: 'Game not found', statusCode: 404 };
            }
            if (game.status !== 'PENDING') {
                return { outcome: 'fail', error: 'Game already started', statusCode: 400 };
            }

            let slot = body.slotIndex;
            if (slot == null) {
                slot = findFirstUnclaimedStudentSlot(game);
            }
            if (slot < 0 || slot >= game.players.length) {
                return { outcome: 'fail', error: 'No open slots available', statusCode: 400 };
            }
            if (game.playerRoles[String(slot)] !== 'student') {
                return { outcome: 'fail', error: 'Invalid slot', statusCode: 400 };
            }
            if (game.slotClaims?.[String(slot)]) {
                return { outcome: 'retry', reason: 'slot_taken' };
            }

            const claimId = (body.claimId ?? '').trim() || crypto.randomUUID();
            game.players[slot] = { ...game.players[slot]!, name: playerName };
            assignSlotClaim(game, slot, claimId);

            let started = false;
            if (isLobbyReadyToStart(game)) {
                activateGame(game);
                started = true;
            }

            await saveGame(game, platform);

            const verified = await loadGame(gameId!, platform);
            const joined = verified?.slotClaims?.[String(slot)] === claimId;
            if (!verified || !joined) {
                return { outcome: 'retry', reason: 'stale_read' };
            }

            return {
                outcome: 'success',
                result: { slot, claimId, started, game: verified }
            };
        }
    });

    if (!joinOutcome.ok) {
        return json({ error: joinOutcome.error }, { status: joinOutcome.statusCode });
    }

    const { slot, claimId, started, game } = joinOutcome.result;

    const notifyType = started ? 'gameStarted' : 'gameUpdate';
    void notifySessionWorker(platform, gameId!, { type: notifyType, gameState: game });

    return json({
        playerSlotIndex: slot,
        claimId,
        player: game.players[slot],
        game,
        started
    });
};

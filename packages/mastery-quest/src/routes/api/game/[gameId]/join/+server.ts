import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { loadGame, saveGame, resolveInviteToken as resolveInviteFromKv } from '#lib/server/storage/GameStorage.js';
import {
    assignSlotClaim,
    activateOnFirstStudent,
    canJoinAsStudent,
    canJoinAsObserver,
    findFirstUnclaimedObserverSlot,
    resolveInviteToken
} from '@mastery-quest/game-core/gameRecord';
import { createInitialStudentState } from '@mastery-quest/game-core/mastery';
import { notifySessionWorker } from '#lib/server/notify.js';
import {
    findFirstUnclaimedStudentSlot,
    joinPendingGameWithRetry,
    validatePlayerNameLength
} from 'multiplayer-framework/shared';
import type { MasteryQuestGameRecord, PlayerRole } from '@mastery-quest/game-core/types';

type JoinResult = {
    slot: number;
    claimId: string;
    activated: boolean;
    role: PlayerRole;
    game: MasteryQuestGameRecord;
};

export const POST: RequestHandler = async ({ params, request, platform }) => {
    const { gameId: paramGameId } = params;

    const body = (await request.json()) as {
        playerName?: string;
        slotIndex?: number;
        claimId?: string;
        role?: PlayerRole;
        inviteToken?: string;
    };

    const playerName = body.playerName?.trim() ?? '';
    const nameLength = validatePlayerNameLength(playerName);
    if (!nameLength.valid) return json({ error: nameLength.error }, { status: 400 });

    let targetGameId = paramGameId!;
    let requestedRole: PlayerRole = 'student';

    if (body.inviteToken) {
        const resolved = await resolveInviteFromKv(body.inviteToken, platform);
        if (!resolved) {
            return json({ error: 'Invalid invite link' }, { status: 404 });
        }
        targetGameId = resolved.gameId;
        requestedRole = resolved.role;
        if (paramGameId && paramGameId !== 'invite' && paramGameId !== resolved.gameId) {
            return json({ error: 'Invite does not match classroom' }, { status: 400 });
        }
    } else if (body.role === 'observer') {
        return json({ error: 'Observer join requires an invite link' }, { status: 400 });
    }

    const joinOutcome = await joinPendingGameWithRetry<JoinResult>({
        gameId: targetGameId,
        attempt: async () => {
            const game = await loadGame(targetGameId, platform);
            if (!game) {
                return { outcome: 'fail', error: 'Classroom not found', statusCode: 404 };
            }

            if (body.inviteToken) {
                const roleFromGame = resolveInviteToken(game, body.inviteToken);
                if (!roleFromGame) {
                    return { outcome: 'fail', error: 'Invalid invite link', statusCode: 404 };
                }
                requestedRole = roleFromGame;
            }

            if (requestedRole === 'student' && !canJoinAsStudent(game)) {
                return {
                    outcome: 'fail',
                    error: game.status === 'COMPLETED' ? 'Classroom has ended' : 'No open student seats',
                    statusCode: 400
                };
            }
            if (requestedRole === 'observer' && !canJoinAsObserver(game)) {
                return {
                    outcome: 'fail',
                    error: game.status === 'COMPLETED' ? 'Classroom has ended' : 'No open observer seats',
                    statusCode: 400
                };
            }

            let slot = body.slotIndex;
            if (slot == null) {
                slot =
                    requestedRole === 'observer'
                        ? findFirstUnclaimedObserverSlot(game)
                        : findFirstUnclaimedStudentSlot(game);
            }
            if (slot < 0 || slot >= game.players.length) {
                return { outcome: 'fail', error: 'No open slots available', statusCode: 400 };
            }
            if (game.playerRoles[String(slot)] !== requestedRole) {
                return { outcome: 'fail', error: 'Invalid slot', statusCode: 400 };
            }
            if (game.slotClaims?.[String(slot)]) {
                return { outcome: 'retry', reason: 'slot_taken' };
            }

            const claimId = (body.claimId ?? '').trim() || crypto.randomUUID();
            game.players[slot] = { ...game.players[slot]!, name: playerName };
            assignSlotClaim(game, slot, claimId);

            if (requestedRole === 'student' && !game.mq.studentStates[String(slot)]) {
                game.mq.studentStates[String(slot)] = createInitialStudentState(game.mq.subSkills);
            }

            const activated = requestedRole === 'student' ? activateOnFirstStudent(game) : false;
            game.lastUpdateAt = Date.now();

            await saveGame(game, platform);

            const verified = await loadGame(targetGameId, platform);
            const joined = verified?.slotClaims?.[String(slot)] === claimId;
            if (!verified || !joined) {
                return { outcome: 'retry', reason: 'stale_read' };
            }

            return {
                outcome: 'success',
                result: { slot, claimId, activated, role: requestedRole, game: verified }
            };
        }
    });

    if (!joinOutcome.ok) {
        return json({ error: joinOutcome.error }, { status: joinOutcome.statusCode });
    }

    const { slot, claimId, activated, role, game } = joinOutcome.result;

    // Await notify so Cloudflare Pages does not cancel the fetch when this
    // handler returns. The DO ACKs immediately; openings run async inside it.
    if (activated) {
        await notifySessionWorker(platform, game.gameId, {
            type: 'gameStarted',
            gameState: game,
            slotIndex: slot
        });
    } else if (role === 'student' && game.status === 'ACTIVE') {
        await notifySessionWorker(platform, game.gameId, {
            type: 'studentJoined',
            gameState: game,
            slotIndex: slot
        });
    } else {
        await notifySessionWorker(platform, game.gameId, { type: 'gameUpdate', gameState: game });
    }

    return json({
        gameId: game.gameId,
        playerSlotIndex: slot,
        claimId,
        player: game.players[slot],
        role,
        game,
        started: game.status === 'ACTIVE',
        activated
    });
};

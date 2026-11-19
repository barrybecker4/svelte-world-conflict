import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { loadGame, resolveInviteToken } from '#lib/server/storage/GameStorage.js';
import { canJoinAsObserver, canJoinAsStudent, claimedSlotKeys } from '@mastery-quest/game-core/gameRecord';

/** Resolve an invite token to classroom metadata (no secrets). */
export const GET: RequestHandler = async ({ params, platform }) => {
    const token = params.token?.trim() ?? '';
    if (!token) return json({ error: 'token required' }, { status: 400 });

    const resolved = await resolveInviteToken(token, platform);
    if (!resolved) return json({ error: 'Invalid invite link' }, { status: 404 });

    const game = await loadGame(resolved.gameId, platform);
    if (!game) return json({ error: 'Classroom not found' }, { status: 404 });

    const canJoin =
        resolved.role === 'student' ? canJoinAsStudent(game) : canJoinAsObserver(game);

    return json({
        gameId: game.gameId,
        role: resolved.role,
        topic: game.mq.topic,
        status: game.status,
        visibility: game.visibility,
        canJoin,
        claimedStudents: claimedSlotKeys(game).filter(s => game.playerRoles[s] === 'student').length,
        maxStudents: game.maxStudents,
        expiresAt: game.expiresAt
    });
};

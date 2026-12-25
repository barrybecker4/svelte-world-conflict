import { json, type RequestHandler } from '@sveltejs/kit';
import { namedSeatRoutes } from '#lib/server/namedSeatRoutes.js';
import { GameStorage } from '#lib/server/GameStorage.js';
import { runEthicsCheckMutation } from '#lib/server/runEthicsCheckMutation.js';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async event => {
    const { params, platform, request } = event;
    const gameId = params.gameId;
    if (!gameId) return json({ error: 'Game ID is required' }, { status: 400 });

    let peekStatus: string | null = null;
    try {
        const storage = GameStorage.create(requirePlatform(platform as App.Platform | undefined));
        const peek = await storage.loadGame(gameId);
        peekStatus = peek?.status ?? null;
    } catch {
        /* fall through to pending leave handler */
    }

    if (peekStatus === 'ACTIVE') {
        const body = (await request.json().catch(() => null)) as {
            slotIndex?: number;
            playerSlotIndex?: number;
        } | null;
        const actorSlot = body?.slotIndex ?? body?.playerSlotIndex;
        if (typeof actorSlot !== 'number' || !Number.isSafeInteger(actorSlot) || actorSlot < 0) {
            return json({ error: 'A valid slot index is required' }, { status: 400 });
        }
        return runEthicsCheckMutation(platform as App.Platform | undefined, gameId, actorSlot, () => ({
            type: 'LEAVE',
            actorSlot
        }));
    }

    if (peekStatus === 'COMPLETED') {
        return json({ success: true });
    }

    return namedSeatRoutes.leave(event);
};

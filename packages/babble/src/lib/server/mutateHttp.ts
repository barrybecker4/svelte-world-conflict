import { json } from '@sveltejs/kit';
import { redactGameForSlot } from '$lib/game/redact';
import type { MutateOutcome } from './mutateWithRetry';
import { WebSocketNotifications } from './WebSocketNotifier';

export async function jsonFromMutateOutcome(
    outcome: MutateOutcome,
    opts: {
        slot: number;
        gameId: string;
        removeFromLobbyWhenCompleted?: boolean;
    }
): Promise<Response> {
    if (outcome.kind === 'error') {
        return json({ error: outcome.error }, { status: outcome.status });
    }
    if (outcome.kind === 'rejected') {
        return json(
            { ok: false, reason: outcome.reason, invalidWords: outcome.invalidWords },
            { status: 200 }
        );
    }

    await WebSocketNotifications.gameUpdate(outcome.game);
    if (opts.removeFromLobbyWhenCompleted && outcome.game.status === 'COMPLETED') {
        await WebSocketNotifications.lobbyGameRemoved(opts.gameId);
    }

    return json({
        ok: true,
        game: redactGameForSlot(outcome.game, opts.slot)
    });
}

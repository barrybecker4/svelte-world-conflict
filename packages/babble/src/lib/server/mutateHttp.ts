import { json } from '@sveltejs/kit';
import { redactGameForSlot } from '#lib/game/redact.js';
import type { GameRecord } from '#lib/game/types.js';
import type { PlayOutcome } from '#lib/game/play/apply.js';
import type { MutateApplyResult, MutateGameRecordOutcome } from 'multiplayer-framework/shared';
import { WebSocketNotifications } from './WebSocketNotifier';

/** Map domain play outcome → framework OCC apply result. */
export function playOutcomeToApply(result: PlayOutcome): MutateApplyResult {
    if (!result.ok) {
        return {
            ok: false,
            reason: result.reason,
            details: result.invalidWords ? { invalidWords: result.invalidWords } : undefined
        };
    }
    return { ok: true };
}

export async function jsonFromMutateOutcome(
    outcome: MutateGameRecordOutcome<GameRecord>,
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
        const invalidWords = outcome.details?.invalidWords;
        return json(
            {
                ok: false,
                reason: outcome.reason,
                invalidWords: Array.isArray(invalidWords) ? (invalidWords as string[]) : undefined
            },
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

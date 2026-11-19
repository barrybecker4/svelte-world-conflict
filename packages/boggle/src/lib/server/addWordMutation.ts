import type { GameRecord } from '#lib/game/types.js';
import { isPlayingPhase } from '#lib/game/phases.js';
import { validateWordSubmission } from '#lib/game/pathValidation.js';
import type { MutateApplyResult } from 'multiplayer-framework/shared';

/** In-memory add-word apply for OCC mutate (no I/O). */
export function applyAddWordMutation(
    game: GameRecord,
    slot: number,
    rawWord: string,
    now: number
): MutateApplyResult<string> {
    if (!isPlayingPhase(game)) {
        return { ok: false, status: 400, error: 'Word entry is closed' };
    }
    if (now >= game.boggle.phaseEndsAt) {
        return { ok: false, status: 400, error: 'Time is up' };
    }

    const player = game.players.find(p => p.slotIndex === slot);
    if (!player?.name) {
        return { ok: false, status: 403, error: 'Invalid player slot' };
    }

    const key = String(slot);
    const existing = game.boggle.wordsBySlot[key] ?? [];
    const validation = validateWordSubmission(game.boggle.grid, rawWord);
    if (!validation.ok) {
        return { ok: false, reason: validation.reason };
    }

    if (existing.some(w => w.toUpperCase() === validation.word)) {
        return { ok: false, reason: 'Already submitted' };
    }

    game.boggle.wordsBySlot[key] = [...existing, validation.word];
    return { ok: true, data: validation.word };
}

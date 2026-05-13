import type { GameRecord, FermiQuestion, FermiQuestionWithoutTruth, Submission, SubmissionWire } from './types';

function stripTruth(q: FermiQuestion | FermiQuestionWithoutTruth | null): FermiQuestionWithoutTruth | null {
    if (!q) return null;
    if (!('truth' in q)) return q;
    const { truth: _t, answerExplanation: _e, ...rest } = q;
    return rest;
}

function maskSubmissions(
    subs: GameRecord['fermi']['submissions'],
    forSlot: number | null
): Record<string, SubmissionWire | undefined> {
    const out: Record<string, SubmissionWire | undefined> = {};
    for (const [k, v] of Object.entries(subs)) {
        if (!v) {
            out[k] = undefined;
            continue;
        }
        if (forSlot !== null && k === String(forSlot)) {
            out[k] = v;
        } else {
            out[k] = { submitted: true };
        }
    }
    return out;
}

/**
 * `forSlot` null: mask all numeric submissions (WebSocket broadcast).
 * `forSlot` number: reveal own submission only.
 */
export function redactGameForApi(game: GameRecord, forSlot: number | null): GameRecord {
    const f = game.fermi;
    if (game.status === 'PENDING') {
        return game;
    }

    if (f.phase === 'ANSWERING') {
        const q = f.currentQuestion ? stripTruth(f.currentQuestion) : null;
        return {
            ...game,
            fermi: {
                ...f,
                currentQuestion: q,
                submissions: maskSubmissions(f.submissions, forSlot)
            }
        };
    }

    return game;
}

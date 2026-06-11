import type { NarrativeChunk } from '../llm/types';
import { coerceToNarrativeText } from '../llm/coerceNarrativeText';
import { dndLog } from '../dndLog';
import {
    narrativeHasRepeatedParagraph,
    trimRepetitiveNarrative
} from './trimRepetitiveNarrative';

export interface ConsumeNarrativeOptions {
    firstTokenMs: number;
    totalMs: number;
    onText: (text: string) => void;
}

function delay(ms: number): Promise<{ timedOut: true }> {
    return new Promise((resolve) => setTimeout(() => resolve({ timedOut: true }), ms));
}

/**
 * Consumes an LLM narrative stream with first-token and total wall-clock timeouts.
 */
export async function consumeNarrativeStream(
    gameId: string,
    stream: AsyncIterable<NarrativeChunk>,
    options: ConsumeNarrativeOptions
): Promise<string> {
    const started = Date.now();
    let narrative = '';
    let firstTokenLogged = false;
    const iter = stream[Symbol.asyncIterator]();
    let pending = iter.next();

    while (true) {
        const elapsed = Date.now() - started;
        const remainingTotal = options.totalMs - elapsed;
        if (remainingTotal <= 0) {
            throw new Error(`DM turn timed out after ${options.totalMs}ms (no end of stream)`);
        }

        const firstTokenBudget = options.firstTokenMs - elapsed;
        const waitMs =
            !firstTokenLogged && firstTokenBudget > 0
                ? Math.min(firstTokenBudget, remainingTotal)
                : remainingTotal;

        const raced = await Promise.race([pending, delay(waitMs)]);
        if ('timedOut' in raced && raced.timedOut) {
            if (!firstTokenLogged) {
                throw new Error(`DM first token timed out after ${options.firstTokenMs}ms`);
            }
            throw new Error(`DM turn timed out after ${options.totalMs}ms`);
        }

        const step = raced as IteratorResult<NarrativeChunk>;
        if (step.done) break;

        const chunk = step.value;
        if (chunk.type === 'text') {
            const text = coerceToNarrativeText(chunk.data);
            if (!text) {
                pending = iter.next();
                continue;
            }
            if (!firstTokenLogged) {
                firstTokenLogged = true;
                dndLog(gameId, 'llm_first_token', { ms: Date.now() - started });
            }
            const candidate = narrative + text;
            if (narrativeHasRepeatedParagraph(candidate)) {
                const trimmed = trimRepetitiveNarrative(candidate);
                const safe = trimmed.slice(narrative.length);
                narrative = trimmed;
                if (safe) options.onText(safe);
                dndLog(gameId, 'llm_stream_stopped_repetition', {
                    ms: Date.now() - started,
                    chars: narrative.length
                });
                break;
            }
            narrative = candidate;
            options.onText(text);
        }

        pending = iter.next();
    }

    dndLog(gameId, 'llm_stream_complete', {
        ms: Date.now() - started,
        chars: narrative.length
    });
    return narrative;
}

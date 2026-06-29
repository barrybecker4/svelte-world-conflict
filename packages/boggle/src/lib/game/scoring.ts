import type { RoundBreakdown, SlotBreakdown, WordResult } from './types';
import { validateWordSubmission } from './pathValidation';

export function wordPoints(length: number): number {
    if (length <= 4) return 1;
    if (length === 5) return 2;
    if (length === 6) return 3;
    if (length === 7) return 5;
    return 11;
}

export function findDuplicateWords(wordsBySlot: Record<string, string[]>): Set<string> {
    const counts = new Map<string, number>();
    for (const words of Object.values(wordsBySlot)) {
        const seen = new Set<string>();
        for (const w of words) {
            const key = w.toUpperCase();
            if (seen.has(key)) continue;
            seen.add(key);
            counts.set(key, (counts.get(key) ?? 0) + 1);
        }
    }
    const dupes = new Set<string>();
    for (const [word, count] of counts) {
        if (count >= 2) dupes.add(word);
    }
    return dupes;
}

export function scoreRound(
    grid: string[][],
    wordsBySlot: Record<string, string[]>,
    slotIndices: number[]
): RoundBreakdown {
    const duplicateWords = findDuplicateWords(wordsBySlot);
    const bySlot: Record<string, SlotBreakdown> = {};

    for (const slot of slotIndices) {
        const key = String(slot);
        const submitted = wordsBySlot[key] ?? [];
        const words: WordResult[] = [];
        let roundPoints = 0;

        for (const raw of submitted) {
            const validation = validateWordSubmission(grid, raw);
            const word = validation.ok ? validation.word : raw.toUpperCase();
            const duplicate = duplicateWords.has(word);
            const length = word.length;
            let valid = validation.ok;
            let reason = validation.ok ? undefined : validation.reason;
            let points = 0;

            if (!valid) {
                points = 0;
            } else if (duplicate) {
                valid = false;
                reason = 'Duplicate word';
                points = 0;
            } else {
                points = wordPoints(length);
                roundPoints += points;
            }

            words.push({ word, length, points, valid, duplicate, reason });
        }

        bySlot[key] = { words, roundPoints };
    }

    return { bySlot, duplicateWords: [...duplicateWords].sort() };
}

export function pickWinners(scores: Record<string, number>, slots: number[]): number[] {
    let best = -1;
    const winners: number[] = [];
    for (const slot of slots) {
        const pts = scores[String(slot)] ?? 0;
        if (pts > best) {
            best = pts;
            winners.length = 0;
            winners.push(slot);
        } else if (pts === best && best >= 0) {
            winners.push(slot);
        }
    }
    return winners;
}

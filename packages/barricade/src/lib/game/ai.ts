import { cloneBarricadeState } from './state';
import type { AiDifficulty, BarricadeState, FullMove } from './types';
import { fallbackMove, generateCandidatesAsync } from './ai/candidates';
import { chooseBestMove, minimaxAsync } from './ai/search';
import { aiThinkingFraction, yieldToPaint } from './ai/thinking';
import { applyFullMove } from './moves';

export { aiThinkingFraction } from './ai/thinking';
export { generateCandidates, moveKey } from './ai/candidates';

export function depthFor(difficulty: AiDifficulty): number {
    if (difficulty === 'easy') return 1;
    if (difficulty === 'hard') return 3;
    return 2;
}

export function chooseAiMove(state: BarricadeState, depth: number): FullMove {
    return chooseBestMove(state, depth);
}

/** Same search as chooseAiMove, yielding so the UI can paint a thinking bar. */
export async function chooseAiMoveAsync(
    state: BarricadeState,
    depth: number,
    onProgress: (fraction: number) => void
): Promise<FullMove> {
    const local = cloneBarricadeState(state);
    let phase: 'preparing' | 'searching' = 'preparing';
    let steps = 0;
    let rootIndex = 0;
    let rootCount = 1;
    let sinceYield = 0;

    const report = () => onProgress(aiThinkingFraction(phase, steps, rootIndex, rootCount));
    const tick = async () => {
        steps += 1;
        report();
        sinceYield += 1;
        if (sinceYield >= 4) {
            sinceYield = 0;
            await yieldToPaint();
        }
    };

    onProgress(0);
    await yieldToPaint();

    const moves = await generateCandidatesAsync(local, tick);
    if (moves.length === 0) {
        const fallback = fallbackMove(local);
        if (!fallback) throw new Error('No legal move');
        onProgress(1);
        return fallback;
    }

    phase = 'searching';
    rootCount = moves.length;
    steps = 0;
    report();
    await yieldToPaint();

    const maximizing = local.currentPlayer === 0;
    let best = moves[0];
    let bestScore = maximizing ? -Infinity : Infinity;
    let alpha = -Infinity;
    let beta = Infinity;
    for (let i = 0; i < moves.length; i++) {
        rootIndex = i;
        steps = 0;
        report();
        const move = moves[i];
        const score = await minimaxAsync(applyFullMove(local, move), depth - 1, alpha, beta, tick);
        if (maximizing) {
            if (score > bestScore) {
                bestScore = score;
                best = move;
            }
            if (score > alpha) alpha = score;
        } else if (score < bestScore) {
            bestScore = score;
            best = move;
            if (score < beta) beta = score;
        } else if (score < beta) {
            beta = score;
        }
        rootIndex = i + 1;
        steps = 0;
        report();
        await yieldToPaint();
    }
    onProgress(1);
    return best;
}

import type { MasteryQuestGameState } from '@mastery-quest/game-core/types';

/** Heuristic “teaching progress” so conflict retries / notify cache never wipe openings. */
export function mqProgressScore(mq: MasteryQuestGameState): number {
    let score = 0;
    if (mq.classIntroStarted) score += 1000;
    score += mq.broadcastMessages.length * 100;
    for (const state of Object.values(mq.studentStates)) {
        if (state.openingStarted) score += 50;
        score += state.chatHistory.length * 10;
        score += Math.round(state.overallMastery);
    }
    return score;
}

/** Prefer the mq snapshot with more intro/chat progress. */
export function preferRicherMq(a: MasteryQuestGameState, b: MasteryQuestGameState): MasteryQuestGameState {
    return mqProgressScore(a) >= mqProgressScore(b) ? a : b;
}

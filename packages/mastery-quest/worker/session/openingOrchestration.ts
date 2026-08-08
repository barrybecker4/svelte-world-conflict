import type { MasteryQuestGameRecord, TeachingMessage } from '@mastery-quest/game-core/types';

/**
 * Claim the class-intro slot before any await/LLM work.
 * Source of truth for "already done" is broadcastMessages — classIntroStarted alone
 * may be left set if the DO was evicted mid-LLM after a durable reserve save.
 */
export function reserveClassIntro(game: MasteryQuestGameRecord): boolean {
    if (game.mq.broadcastMessages.length > 0) {
        game.mq.classIntroStarted = true;
        return false;
    }
    game.mq.classIntroStarted = true;
    return true;
}

export function commitClassIntro(game: MasteryQuestGameRecord, message: TeachingMessage): void {
    if (!game.mq.broadcastMessages.some(m => m.id === message.id)) {
        game.mq.broadcastMessages.push(message);
    }
    game.mq.classIntroStarted = true;
}

/**
 * Claim personal opening before LLM. "Already done" = a non-broadcast teacher
 * message in chatHistory (openingStarted alone can be a stale mid-LLM reserve).
 */
export function reserveStudentOpening(game: MasteryQuestGameRecord, slotIndex: number): boolean {
    const state = game.mq.studentStates[String(slotIndex)];
    if (!state) return false;
    if (state.chatHistory.some(m => m.role === 'teacher' && !m.broadcast)) {
        state.openingStarted = true;
        return false;
    }
    state.openingStarted = true;
    return true;
}

export function commitStudentOpening(
    game: MasteryQuestGameRecord,
    slotIndex: number,
    message: TeachingMessage
): void {
    const state = game.mq.studentStates[String(slotIndex)];
    if (!state) return;
    if (!state.chatHistory.some(m => m.id === message.id)) {
        state.chatHistory.push(message);
    }
    state.openingStarted = true;
}

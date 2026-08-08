import type { MasteryQuestGameRecord, TeachingMessage } from '@mastery-quest/game-core/types';

/**
 * Claim the class-intro slot before any await/LLM work so concurrent callers
 * (join notify + subscribe backfill) see the reservation even if the lock is
 * released or they hold a different game object reference.
 */
export function reserveClassIntro(game: MasteryQuestGameRecord): boolean {
    if (game.mq.classIntroStarted || game.mq.broadcastMessages.length > 0) {
        if (!game.mq.classIntroStarted && game.mq.broadcastMessages.length > 0) {
            game.mq.classIntroStarted = true;
        }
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

/** Claim personal opening before LLM so a racing second trigger no-ops. */
export function reserveStudentOpening(game: MasteryQuestGameRecord, slotIndex: number): boolean {
    const state = game.mq.studentStates[String(slotIndex)];
    if (!state) return false;
    if (state.openingStarted) return false;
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

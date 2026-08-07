import type { MasteryQuestGameRecord, StudentState, TeachingMessage } from './types';

/** Returns chat history visible to a student slot: their own private messages + broadcasts. */
export function visibleChatForSlot(game: MasteryQuestGameRecord, slotIndex: number): TeachingMessage[] {
    const state = game.mq.studentStates[String(slotIndex)];
    if (!state) return [...game.mq.broadcastMessages];

    const seen = new Set<string>();
    const combined: TeachingMessage[] = [];

    for (const msg of game.mq.broadcastMessages) {
        if (!seen.has(msg.id)) {
            seen.add(msg.id);
            combined.push(msg);
        }
    }
    for (const msg of state.chatHistory) {
        if (!msg.broadcast && !seen.has(msg.id)) {
            seen.add(msg.id);
            combined.push(msg);
        }
    }

    return combined.sort((a, b) => a.timestamp - b.timestamp);
}

/** Filters a game record down to only what a student at slotIndex should see. */
export function filterGameRecordForSlot(game: MasteryQuestGameRecord, slotIndex: number): MasteryQuestGameRecord {
    const filteredStudentStates: Record<string, StudentState> = {};

    for (const [slot, state] of Object.entries(game.mq.studentStates)) {
        if (Number(slot) === slotIndex) {
            filteredStudentStates[slot] = {
                ...state,
                chatHistory: visibleChatForSlot(game, slotIndex).filter(m => !m.broadcast)
            };
        } else {
            filteredStudentStates[slot] = {
                ...state,
                chatHistory: [],
                subSkillMastery: game.mq.showPeerProgress ? state.subSkillMastery : {},
                overallMastery: game.mq.showPeerProgress ? state.overallMastery : 0
            };
        }
    }

    const { slotClaims, studentInviteToken: _s, observerInviteToken: _o, ...rest } = game;
    return {
        ...rest,
        studentInviteToken: '',
        observerInviteToken: '',
        claimedSlots: Object.keys(slotClaims ?? {}),
        mq: {
            ...game.mq,
            studentStates: filteredStudentStates,
            broadcastMessages: game.mq.broadcastMessages
        }
    };
}

/** Observers see everything unfiltered except claim UUIDs. Invite tokens kept for host share UI. */
export function filterGameRecordForObserver(game: MasteryQuestGameRecord): MasteryQuestGameRecord {
    const { slotClaims, ...rest } = game;
    return { ...rest, claimedSlots: Object.keys(slotClaims ?? {}) };
}

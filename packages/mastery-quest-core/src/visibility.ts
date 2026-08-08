import type { MasteryQuestGameRecord, StudentState, TeachingMessage } from './types';
import { claimedSlotsFrom } from './classroom/secrets';

function mergeMessagesById(...groups: TeachingMessage[][]): TeachingMessage[] {
    const seen = new Set<string>();
    const combined: TeachingMessage[] = [];
    for (const group of groups) {
        for (const msg of group) {
            if (seen.has(msg.id)) continue;
            seen.add(msg.id);
            combined.push(msg);
        }
    }
    return combined;
}

function sortByTimestamp(messages: TeachingMessage[]): TeachingMessage[] {
    return messages.sort((a, b) => a.timestamp - b.timestamp);
}

/** Returns chat history visible to a student slot: their own private messages + broadcasts. */
export function visibleChatForSlot(game: MasteryQuestGameRecord, slotIndex: number): TeachingMessage[] {
    const state = game.mq.studentStates[String(slotIndex)];
    const broadcasts = game.mq.broadcastMessages;
    if (!state) return sortByTimestamp([...broadcasts]);

    const privateMessages = state.chatHistory.filter(msg => !msg.broadcast);
    return sortByTimestamp(mergeMessagesById(broadcasts, privateMessages));
}

function redactPeerStudentState(state: StudentState, showPeerProgress: boolean): StudentState {
    if (showPeerProgress) {
        return {
            ...state,
            chatHistory: []
        };
    }
    return {
        subSkillMastery: {},
        overallMastery: 0,
        currentSubSkillId: null,
        masteryLevel: 'recall',
        consecutiveMisses: 0,
        chatHistory: []
    };
}

function pendingImagesForSlot(
    pending: MasteryQuestGameRecord['mq']['pendingImagesBySlot'],
    slotIndex: number
): MasteryQuestGameRecord['mq']['pendingImagesBySlot'] {
    const key = String(slotIndex);
    const own = pending[key];
    return own ? { [key]: own } : {};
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
            filteredStudentStates[slot] = redactPeerStudentState(state, game.mq.showPeerProgress);
        }
    }

    const { slotClaims: _claims, ...rest } = game;
    return {
        ...rest,
        studentInviteToken: '',
        observerInviteToken: '',
        claimedSlots: claimedSlotsFrom(game),
        mq: {
            ...game.mq,
            studentStates: filteredStudentStates,
            pendingImagesBySlot: pendingImagesForSlot(game.mq.pendingImagesBySlot, slotIndex),
            broadcastMessages: game.mq.broadcastMessages
        }
    };
}

/** Observers see everything unfiltered except claim UUIDs. Invite tokens kept for host share UI. */
export function filterGameRecordForObserver(game: MasteryQuestGameRecord): MasteryQuestGameRecord {
    const { slotClaims: _claims, ...rest } = game;
    return { ...rest, claimedSlots: claimedSlotsFrom(game) };
}

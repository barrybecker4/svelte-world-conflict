import type { ChatMessage } from '@dnd/game-core/types';
import type { DmPhase } from './dmPhase';

export function isDmTurnInProgress(phase: DmPhase): boolean {
    return (
        phase === 'queued' ||
        phase === 'preparing' ||
        phase === 'writing' ||
        phase === 'committing'
    );
}

/** DM system messages present locally but not yet in a server game snapshot. */
export function pendingLocalDmMessages(
    prevTail: ChatMessage[],
    incomingTail: ChatMessage[]
): ChatMessage[] {
    const incomingIds = new Set(incomingTail.map((m) => m.id));
    return prevTail.filter(
        (m) => m.authorSlot === 'DM' && m.kind === 'system' && !incomingIds.has(m.id)
    );
}

/** True when every local DM system message is also present in the incoming chat tail. */
export function incomingChatTailCaughtUp(
    prevTail: ChatMessage[],
    incomingTail: ChatMessage[]
): boolean {
    return pendingLocalDmMessages(prevTail, incomingTail).length === 0;
}

/** Keep optimistic DM lines until the server snapshot includes them. */
export function mergeChatTailWithPendingLocalDm(
    prevTail: ChatMessage[],
    incomingTail: ChatMessage[]
): ChatMessage[] {
    const pending = pendingLocalDmMessages(prevTail, incomingTail);
    if (pending.length === 0) return incomingTail;
    return [...incomingTail, ...pending];
}

/** Latest DM system message present in nextTail but not in prevTail (by id). */
export function findNewDmSystemMessage(
    prevTail: ChatMessage[],
    nextTail: ChatMessage[]
): ChatMessage | null {
    const prevDmIds = new Set(
        prevTail.filter((m) => m.authorSlot === 'DM' && m.kind === 'system').map((m) => m.id)
    );
    for (let i = nextTail.length - 1; i >= 0; i--) {
        const m = nextTail[i]!;
        if (m.authorSlot === 'DM' && m.kind === 'system' && !prevDmIds.has(m.id)) {
            return m;
        }
    }
    return null;
}

/**
 * While a DM turn is in progress, prefer the longer local tail until the server
 * commits a new DM system message.
 */
export function mergeChatTailDuringDmTurn(
    prevTail: ChatMessage[],
    nextTail: ChatMessage[]
): ChatMessage[] {
    if (findNewDmSystemMessage(prevTail, nextTail)) return nextTail;
    if (prevTail.length > nextTail.length) return prevTail;
    return nextTail;
}

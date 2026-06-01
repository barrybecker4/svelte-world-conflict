import type { ChatMessage } from '@dnd/game-core/types';
import type { DmPhase } from './dmPhase';

export function isDmTurnInProgress(phase: DmPhase): boolean {
    return phase === 'queued' || phase === 'preparing' || phase === 'writing';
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

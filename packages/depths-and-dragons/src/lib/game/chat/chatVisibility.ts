import type { ChatMessage, DndGameState, GameRecord } from '../types';
import { ensurePartyLayout } from '../party/partyMigration';
import { visibleThreadIdsForSlot } from '../party/partyLayout';

export function visibleThreadIdsForGame(game: GameRecord, slot: number): string[] {
    ensurePartyLayout(game.dnd);
    return visibleThreadIdsForSlot(game.dnd.party!, slot);
}

export function filterChatTailForSlot(messages: ChatMessage[], threadIds: string[]): ChatMessage[] {
    const allowed = new Set(threadIds);
    return messages.filter((m) => allowed.has(m.threadId ?? 'main'));
}

export function visibleChatForSlot(game: GameRecord, slot: number): ChatMessage[] {
    const threadIds = visibleThreadIdsForGame(game, slot);
    return filterChatTailForSlot(game.dnd.chatTail, threadIds);
}

export function filterGameRecordForSlot(game: GameRecord, slot: number): GameRecord {
    const visibleThreadIds = new Set(visibleThreadIdsForGame(game, slot));
    // Only expose the pending image if it belongs to a thread this slot can see.
    // When there is no threadId on the image (pre-split game or unified party) everyone sees it.
    const pendingImage =
        !game.dnd.pendingImage?.threadId ||
        visibleThreadIds.has(game.dnd.pendingImage.threadId)
            ? game.dnd.pendingImage
            : undefined;
    return {
        ...game,
        dnd: {
            ...game.dnd,
            chatTail: visibleChatForSlot(game, slot),
            pendingImage
        }
    };
}

export function canSeeMessage(game: GameRecord, slot: number, message: ChatMessage): boolean {
    const threadIds = visibleThreadIdsForGame(game, slot);
    return threadIds.includes(message.threadId ?? 'main');
}

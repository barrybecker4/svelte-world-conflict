import type { ChatMessage, GameRecord } from '../types';
import { ensurePartyLayout } from '../party/partyMigration';
import { activeThreadIdForSlot, visibleThreadIdsForSlot } from '../party/partyLayout';
import { pendingSceneImageForSlot, visiblePendingImagesForSlot } from '../sceneImage/state';
import { clientSafeCompanions } from '../companion/companionVisibility';
import { clientSafeForces } from '../force/forceVisibility';

export function visibleThreadIdsForGame(game: GameRecord, slot: number): string[] {
    ensurePartyLayout(game.dnd);
    return visibleThreadIdsForSlot(game.dnd.party!, slot);
}

export function filterChatTailForSlot(messages: ChatMessage[], threadIds: string[]): ChatMessage[] {
    const allowed = new Set(threadIds);
    return messages.filter(m => allowed.has(m.threadId ?? 'main'));
}

export function visibleChatForSlot(game: GameRecord, slot: number): ChatMessage[] {
    const threadIds = visibleThreadIdsForGame(game, slot);
    return filterChatTailForSlot(game.dnd.chatTail, threadIds);
}

export function filterGameRecordForSlot(game: GameRecord, slot: number): GameRecord {
    const pendingImage = pendingSceneImageForSlot(game.dnd, slot);
    ensurePartyLayout(game.dnd);
    const threadId = activeThreadIdForSlot(game.dnd.party!, slot);
    const rollTheater = game.dnd.rollTheater?.batches.length
        ? {
              batches: game.dnd.rollTheater.batches.filter(b => b.threadId === threadId)
          }
        : game.dnd.rollTheater;
    return {
        ...game,
        dnd: {
            ...game.dnd,
            chatTail: visibleChatForSlot(game, slot),
            pendingImage,
            pendingImagesByThread: visiblePendingImagesForSlot(game.dnd, slot),
            rollTheater,
            companions: clientSafeCompanions(game.dnd.companions),
            forces: clientSafeForces(game.dnd.forces),
            companionSheets: undefined
        }
    };
}

export function canSeeMessage(game: GameRecord, slot: number, message: ChatMessage): boolean {
    const threadIds = visibleThreadIdsForGame(game, slot);
    return threadIds.includes(message.threadId ?? 'main');
}

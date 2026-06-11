import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import { CHAT_HISTORY_PROMPT_MAX } from '@dnd/game-core/chat/constants';
import { ensurePartyLayout } from '@dnd/game-core/party/partyMigration';

export function selectHistoryForPrompt(game: GameRecord, threadIds: string[]): ChatMessage[] {
    const allowed = new Set(threadIds);
    return game.dnd.chatTail
        .filter((m) => allowed.has(m.threadId ?? 'main'))
        .slice(-CHAT_HISTORY_PROMPT_MAX);
}

export function presentSlotsForThread(game: GameRecord, threadId: string): number[] {
    ensurePartyLayout(game.dnd);
    const group = game.dnd.party!.groups.find((g) => g.threadId === threadId);
    if (group) return group.memberSlots;
    return Object.keys(game.dnd.sheets)
        .map((k) => parseInt(k, 10))
        .filter((n) => !Number.isNaN(n));
}

export function visibleThreadIdsForActiveThread(game: GameRecord, threadId: string): string[] {
    ensurePartyLayout(game.dnd);
    const group = game.dnd.party!.groups.find((g) => g.threadId === threadId);
    return group?.visibleThreadIds ?? [threadId];
}

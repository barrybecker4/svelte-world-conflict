import type { DndGameState } from '../types';

export function getRecentObjectiveContext(
    dnd: DndGameState,
    threadId: string,
    maxMessages = 12
): string {
    const tail = dnd.chatTail ?? [];
    return tail
        .filter((m) => m.threadId === threadId && m.text?.trim())
        .slice(-maxMessages)
        .map((m) => m.text.trim())
        .join('\n\n');
}

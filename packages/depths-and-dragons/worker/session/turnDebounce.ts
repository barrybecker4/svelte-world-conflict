import type { ChatMessage } from '@dnd/game-core/types';
import { DEBOUNCE_MS } from '@dnd/game-core/turn/sessionConstants';
import { dndLog, dndWarn } from '../dndLog';
import { debounceKey, type QueuedChat } from './types';

export class TurnDebounce {
    private debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
    private pendingQueue: QueuedChat[] = [];
    private llmInFlight = new Map<string, boolean>();

    isLlmInFlight(gameId: string, threadId: string): boolean {
        return this.llmInFlight.get(debounceKey(gameId, threadId)) ?? false;
    }

    queuedCount(gameId: string, threadId: string): number {
        return this.pendingQueue.filter(q => q.gameId === gameId && q.threadId === threadId).length;
    }

    enqueue(item: QueuedChat): void {
        this.pendingQueue.push(item);
    }

    schedule(
        gameId: string,
        threadId: string,
        onBatch: (gameId: string, threadId: string, messages: ChatMessage[]) => Promise<void>
    ): void {
        const key = debounceKey(gameId, threadId);
        const existing = this.debounceTimers.get(key);
        if (existing) clearTimeout(existing);
        dndLog(gameId, 'debounce_scheduled', { ms: DEBOUNCE_MS, threadId });
        const timer = setTimeout(() => {
            this.debounceTimers.delete(key);
            void this.flush(gameId, threadId, onBatch);
        }, DEBOUNCE_MS);
        this.debounceTimers.set(key, timer);
    }

    async flush(
        gameId: string,
        threadId: string,
        onBatch: (gameId: string, threadId: string, messages: ChatMessage[]) => Promise<void>
    ): Promise<void> {
        const key = debounceKey(gameId, threadId);
        if (this.llmInFlight.get(key)) {
            dndWarn(gameId, 'flush_skipped_llm_in_flight', {
                threadId,
                queued: this.pendingQueue.filter(q => q.gameId === gameId && q.threadId === threadId).length
            });
            return;
        }
        const batch = this.pendingQueue.filter(q => q.gameId === gameId && q.threadId === threadId);
        if (!batch.length) return;
        this.pendingQueue = this.pendingQueue.filter(q => !(q.gameId === gameId && q.threadId === threadId));
        this.llmInFlight.set(key, true);
        dndLog(gameId, 'dm_turn_start', { messages: batch.length, threadId });
        try {
            await onBatch(
                gameId,
                threadId,
                batch.map(b => b.msg)
            );
        } finally {
            this.llmInFlight.delete(key);
            dndLog(gameId, 'dm_turn_end', { threadId });
            const more = this.pendingQueue.filter(q => q.gameId === gameId && q.threadId === threadId);
            if (more.length) this.schedule(gameId, threadId, onBatch);
        }
    }
}

import { DEBOUNCE_MS } from '@mastery-quest/game-core/mastery';
import { mqLog, mqWarn } from '../mqLog';
import { debounceKey, type QueuedMessage } from './types';

export class TurnDebounce {
    private debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
    private pendingQueue: QueuedMessage[] = [];
    private llmInFlight = new Map<string, boolean>();

    isLlmInFlight(gameId: string, slotIndex: number): boolean {
        return this.llmInFlight.get(debounceKey(gameId, slotIndex)) ?? false;
    }

    queuedCount(gameId: string, slotIndex: number): number {
        return this.pendingQueue.filter(
            (q) => q.gameId === gameId && q.slotIndex === slotIndex
        ).length;
    }

    enqueue(item: QueuedMessage): void {
        this.pendingQueue.push(item);
    }

    schedule(
        gameId: string,
        slotIndex: number,
        onBatch: (gameId: string, slotIndex: number, messages: QueuedMessage[]) => Promise<void>
    ): void {
        const key = debounceKey(gameId, slotIndex);
        const existing = this.debounceTimers.get(key);
        if (existing) clearTimeout(existing);
        mqLog(gameId, 'debounce_scheduled', { ms: DEBOUNCE_MS, slotIndex });
        const timer = setTimeout(() => {
            this.debounceTimers.delete(key);
            void this.flush(gameId, slotIndex, onBatch);
        }, DEBOUNCE_MS);
        this.debounceTimers.set(key, timer);
    }

    async flush(
        gameId: string,
        slotIndex: number,
        onBatch: (gameId: string, slotIndex: number, messages: QueuedMessage[]) => Promise<void>
    ): Promise<void> {
        const key = debounceKey(gameId, slotIndex);
        if (this.llmInFlight.get(key)) {
            mqWarn(gameId, 'flush_skipped_llm_in_flight', { slotIndex });
            return;
        }
        const batch = this.pendingQueue.filter(
            (q) => q.gameId === gameId && q.slotIndex === slotIndex
        );
        if (!batch.length) return;
        this.pendingQueue = this.pendingQueue.filter(
            (q) => !(q.gameId === gameId && q.slotIndex === slotIndex)
        );
        this.llmInFlight.set(key, true);
        mqLog(gameId, 'teacher_turn_start', { messages: batch.length, slotIndex });
        try {
            await onBatch(gameId, slotIndex, batch);
        } finally {
            this.llmInFlight.delete(key);
            mqLog(gameId, 'teacher_turn_end', { slotIndex });
            const more = this.pendingQueue.filter(
                (q) => q.gameId === gameId && q.slotIndex === slotIndex
            );
            if (more.length) this.schedule(gameId, slotIndex, onBatch);
        }
    }
}

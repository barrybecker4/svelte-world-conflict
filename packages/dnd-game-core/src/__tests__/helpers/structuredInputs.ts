import type { ChatMessage } from '../../types';
import type { BookkeepingDiff } from '../../bookkeeping/schema';
import type { PlayerBeatPlan } from '../../turn/plan/playerBeatPlan';

export function emptyBeatPlan(overrides: Partial<PlayerBeatPlan> = {}): PlayerBeatPlan {
    return {
        movement: { status: 'none' },
        rolls: [],
        ...overrides
    };
}

export function emptyBookkeepingDiff(overrides: Partial<BookkeepingDiff> = {}): BookkeepingDiff {
    return {
        deltas: [],
        events: [],
        ...overrides
    };
}

export function actionMessage(
    text: string,
    slot = 0,
    threadId = 'main',
    extras: Partial<ChatMessage> = {}
): ChatMessage {
    return {
        id: `msg-${slot}-${Date.now()}`,
        t: Date.now(),
        authorSlot: slot,
        kind: 'action',
        text,
        threadId,
        ...extras
    };
}

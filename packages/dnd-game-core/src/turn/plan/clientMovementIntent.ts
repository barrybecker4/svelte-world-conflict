import type { ChatMessage } from '../../types';
import {
    isEffectivelyNoMovement,
    movementIntentSchema,
    type MovementIntent,
    type PlayerBeatPlan
} from './playerBeatPlan';

export function parseClientMovementIntent(raw: unknown): MovementIntent | undefined {
    const parsed = movementIntentSchema.safeParse(raw);
    if (!parsed.success) return undefined;
    const intent = parsed.data;
    if (intent.steps?.length || intent.destinationRoomId || intent.levelTransition) {
        return intent;
    }
    return undefined;
}

/** First structured movement intent attached to the player batch (map UI). */
export function movementIntentFromBatch(playerMessages: ChatMessage[]): MovementIntent | undefined {
    for (const message of playerMessages) {
        if (!message.movementIntent) continue;
        const intent = parseClientMovementIntent(message.movementIntent);
        if (intent) return intent;
    }
    return undefined;
}

/** When the beat-plan LLM omits movement, copy structured map UI intent only. */
export function mergeClientMovementIntoBeatPlan(
    plan: PlayerBeatPlan,
    playerMessages: ChatMessage[]
): PlayerBeatPlan {
    if (!isEffectivelyNoMovement(plan.movement)) return plan;
    const clientIntent = movementIntentFromBatch(playerMessages);
    if (clientIntent) return { ...plan, movement: clientIntent };
    return plan;
}

export function formatClientMovementIntentsForPrompt(messages: ChatMessage[]): string | undefined {
    const lines: string[] = [];
    for (const message of messages) {
        const intent = message.movementIntent
            ? parseClientMovementIntent(message.movementIntent)
            : undefined;
        if (!intent) continue;
        lines.push(`- slot ${String(message.authorSlot)}: ${JSON.stringify(intent)}`);
    }
    if (lines.length === 0) return undefined;
    return lines.join('\n');
}

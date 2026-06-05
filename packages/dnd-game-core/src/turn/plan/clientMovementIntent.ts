import { listLevelTransitionExits } from '../../map/view/format/levelTransitions';
import { movementIntentForLevelTransition } from '../../map/view/mapClientMovement';
import type { ChatMessage, GameRecord } from '../../types';
import {
    isEffectivelyNoMovement,
    movementIntentSchema,
    type MovementIntent,
    type PlayerBeatPlan
} from './playerBeatPlan';

function isValidMovementIntent(intent: MovementIntent): boolean {
    if (intent.steps?.length) return true;
    if (intent.destinationRoomId?.trim()) return true;
    if (intent.levelTransition?.toRoomId?.trim()) return true;
    return false;
}

export function parseClientMovementIntent(raw: unknown): MovementIntent | undefined {
    const parsed = movementIntentSchema.safeParse(raw);
    if (!parsed.success) return undefined;
    const intent = parsed.data;
    return isValidMovementIntent(intent) ? intent : undefined;
}

/** Recover level-transition intent when map UI sent actionText but movementIntent was dropped. */
export function movementIntentFromTransitionActionText(
    game: GameRecord,
    roomId: string,
    actionText: string
): MovementIntent | undefined {
    const text = actionText.trim();
    if (!text) return undefined;
    const transition = listLevelTransitionExits(game, roomId).find((t) => t.actionText === text);
    if (!transition) return undefined;
    return movementIntentForLevelTransition(transition);
}

function movementIntentFromMessage(
    game: GameRecord | undefined,
    message: ChatMessage
): MovementIntent | undefined {
    if (message.movementIntent) {
        const intent = parseClientMovementIntent(message.movementIntent);
        if (intent) return intent;
    }
    if (!game || typeof message.authorSlot !== 'number') return undefined;
    const roomId = game.dnd.explorationMap?.positions[String(message.authorSlot)]?.trim();
    if (!roomId) return undefined;
    return movementIntentFromTransitionActionText(game, roomId, message.text);
}

/** First structured movement intent from the player batch (map UI or recovered action text). */
export function movementIntentFromBatch(
    playerMessages: ChatMessage[],
    game?: GameRecord
): MovementIntent | undefined {
    for (const message of playerMessages) {
        const intent = movementIntentFromMessage(game, message);
        if (intent) return intent;
    }
    return undefined;
}

/** When the beat-plan LLM omits movement, copy structured map UI intent only. */
export function mergeClientMovementIntoBeatPlan(
    plan: PlayerBeatPlan,
    playerMessages: ChatMessage[],
    game?: GameRecord
): PlayerBeatPlan {
    if (!isEffectivelyNoMovement(plan.movement)) return plan;
    const clientIntent = movementIntentFromBatch(playerMessages, game);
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

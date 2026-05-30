import type { ChatMessage, GameRecord } from '../types';
import { hasMovementLanguage } from '../map/mapDirections';
import { matchLevelTransitionFromPlayerText } from '../map/explorationMapFormat';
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

function movementIntentFromTransitionMatch(
    game: GameRecord,
    roomId: string,
    playerMessages: ChatMessage[]
): MovementIntent | undefined {
    for (const message of playerMessages) {
        if (message.authorSlot === 'DM') continue;
        if (message.kind !== 'action' && message.kind !== 'speech') continue;
        if (message.kind === 'speech' && !hasMovementLanguage(message.text)) continue;
        const match = matchLevelTransitionFromPlayerText(game, roomId, message.text);
        if (!match) continue;
        return {
            levelTransition: {
                kind:
                    match.direction === 'enter'
                        ? 'town'
                        : match.direction === 'down' || match.direction === 'up'
                          ? match.direction
                          : 'custom',
                toLevelId: match.toLevelId,
                toRoomId: match.toRoomId
            }
        };
    }
    return undefined;
}

/** When the beat-plan LLM omits movement, copy map UI intent or a matching level transition. */
export function mergeClientMovementIntoBeatPlan(
    plan: PlayerBeatPlan,
    playerMessages: ChatMessage[],
    game?: GameRecord,
    anchorSlot?: number
): PlayerBeatPlan {
    if (!isEffectivelyNoMovement(plan.movement)) return plan;
    const clientIntent = movementIntentFromBatch(playerMessages);
    if (clientIntent) return { ...plan, movement: clientIntent };

    if (game && anchorSlot != null) {
        const roomId = game.dnd.explorationMap?.positions[String(anchorSlot)]?.trim();
        if (roomId) {
            const textIntent = movementIntentFromTransitionMatch(game, roomId, playerMessages);
            if (textIntent) return { ...plan, movement: textIntent };
        }
    }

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

import { listLevelTransitionExits } from '../../map/view/format/levelTransitions';
import { movementIntentForLevelTransition } from '../../map/view/mapClientMovement';
import type { ChatMessage, GameRecord } from '../../types';
import { partyInActiveCombat } from '../combat/activeCombat';
import {
    isEffectivelyNoMovement,
    movementIntentSchema,
    type MovementIntent,
    type PlayerBeatPlan
} from './playerBeatPlan';

function isValidMovementIntent(intent: MovementIntent): boolean {
    if (intent.steps?.length) return true;
    if (intent.destinationRoomId?.trim()) return true;
    return !!intent.levelTransition?.toRoomId?.trim();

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

function mapUiMovementBlocked(
    game: GameRecord | undefined,
    anchorSlot: number | undefined,
    message: ChatMessage
): boolean {
    if (!message.movementIntent || !game || anchorSlot == null) return false;
    return partyInActiveCombat(game, anchorSlot);
}

function movementIntentFromMessage(
    game: GameRecord | undefined,
    message: ChatMessage,
    anchorSlot?: number
): MovementIntent | undefined {
    if (message.movementIntent) {
        if (mapUiMovementBlocked(game, anchorSlot, message)) return undefined;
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
    game?: GameRecord,
    anchorSlot?: number
): MovementIntent | undefined {
    for (const message of playerMessages) {
        const intent = movementIntentFromMessage(game, message, anchorSlot);
        if (intent) return intent;
    }
    return undefined;
}

/** Map compass/exit clicks were sent but blocked while hostiles share the party room. */
export function hasBlockedMapUiMovementDuringCombat(
    playerMessages: ChatMessage[],
    game: GameRecord,
    anchorSlot: number
): boolean {
    if (!partyInActiveCombat(game, anchorSlot)) return false;
    for (const message of playerMessages) {
        if (!message.movementIntent) continue;
        if (parseClientMovementIntent(message.movementIntent)) return true;
    }
    return false;
}

/** When the beat-plan LLM omits movement, copy structured map UI intent only. */
export function mergeClientMovementIntoBeatPlan(
    plan: PlayerBeatPlan,
    playerMessages: ChatMessage[],
    game?: GameRecord,
    anchorSlot?: number
): PlayerBeatPlan {
    if (!isEffectivelyNoMovement(plan.movement)) return plan;
    const clientIntent = movementIntentFromBatch(playerMessages, game, anchorSlot);
    if (clientIntent) return { ...plan, movement: clientIntent };
    return plan;
}

export function formatClientMovementIntentsForPrompt(
    messages: ChatMessage[],
    game?: GameRecord,
    anchorSlot?: number
): string | undefined {
    if (
        game != null &&
        anchorSlot != null &&
        hasBlockedMapUiMovementDuringCombat(messages, game, anchorSlot)
    ) {
        return undefined;
    }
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

export function formatCombatTravelLockForPrompt(game: GameRecord, anchorSlot: number | undefined): string {
    if (!partyInActiveCombat(game, anchorSlot)) return '';
    return (
        'COMBAT TRAVEL LOCK: Hostiles share the party room — map compass/exit buttons do not apply this beat. ' +
        'Emit movement only when player text clearly flees, retreats, or travels (e.g. "run east", "withdraw to the fungus grove") — not from map UI clicks.\n'
    );
}

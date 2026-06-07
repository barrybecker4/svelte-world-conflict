import type { ChatMessage, Player } from '../../types';
import { formatNarrativeModelLabel } from './modelLabel';
import { sanitizeDmNarrationForPlayers } from '../narration/sanitizeDmNarrationForPlayers';

/**
 * Human-friendly label for a chat message kind:
 * "ooc" → "OOC Ask"; everything else stays as-is.
 */
export function chatKindLabel(kind: ChatMessage['kind'], message?: ChatMessage): string {
    if (message?.oocIntent?.type === 'wwik') {
        return `WWIK · ${message.oocIntent.skill}`;
    }
    if (kind === 'ooc') return 'OOC Ask';
    return kind;
}

/**
 * Display name for a player slot. Returns "Player {slot}" if the slot has no
 * resolved name (e.g. empty player or unknown slot).
 */
export function playerNameForSlot(slot: number, players: Player[]): string {
    const name = players.find((p) => p.slotIndex === slot)?.name.trim();
    return name || `Player ${slot}`;
}

/** Author label shown above a chat bubble. */
export function chatAuthorLabel(message: ChatMessage, players: Player[]): string {
    if (message.authorSlot === 'DM') return 'Game Master';
    return playerNameForSlot(message.authorSlot, players);
}

/**
 * Optional parenthesized suffix shown next to the author name (e.g. "(action)" or "(llama-3.1)").
 * - DM system messages: narrative model label, if any.
 * - DM non-speech: human label for the kind.
 * - Player non-speech: human label for the kind.
 * - All speech: no suffix (returns null).
 */
export function chatAuthorSuffix(
    message: ChatMessage,
    fallbackDmModel: string
): string | null {
    if (message.authorSlot === 'DM') {
        if (message.kind === 'system') {
            const model = message.model ?? fallbackDmModel;
            return model ? formatNarrativeModelLabel(model) : null;
        }
        if (message.kind !== 'speech') return chatKindLabel(message.kind, message);
        return null;
    }
    if (message.kind !== 'speech') return chatKindLabel(message.kind, message);
    return null;
}

/** Text shown for a message: strip DM image tags and combat stat blocks from chat. */
export function displayMessageText(message: ChatMessage): string {
    if (message.authorSlot === 'DM') return sanitizeDmNarrationForPlayers(message.text);
    return message.text;
}

/**
 * Filter out DM messages whose display text is empty after stripping image tags.
 * Player messages are always shown.
 */
export function visibleChatMessages(messages: ChatMessage[]): ChatMessage[] {
    return messages.filter(
        (m) =>
            !m.internal &&
            (m.authorSlot !== 'DM' || displayMessageText(m).trim().length > 0)
    );
}

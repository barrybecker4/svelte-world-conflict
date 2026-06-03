import type { CharacterSheet, ChatMessage } from '@dnd/game-core/types';
import { characterLabelForSlot } from '@dnd/game-core/character/helpers/characterLabel';

export { characterLabelForSlot };

export function formatChatMessageForLlm(
    m: Pick<ChatMessage, 'authorSlot' | 'kind' | 'text'>,
    sheets: Record<string, CharacterSheet>
): string {
    const who = m.authorSlot === 'DM' ? 'DM' : characterLabelForSlot(sheets, m.authorSlot);
    return `[${who} / ${m.kind}] ${m.text}`;
}

export function formatPlayerTurnsForBookkeeping(
    messages: ChatMessage[],
    sheets: Record<string, CharacterSheet>
): string {
    return messages
        .map((m) => {
            if (m.authorSlot === 'DM') return `[DM] ${m.text}`;
            return formatChatMessageForLlm(m, sheets);
        })
        .join('\n');
}

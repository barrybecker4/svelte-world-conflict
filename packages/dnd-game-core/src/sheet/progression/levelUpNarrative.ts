import { appendChatMessage } from '../../chat/chatTail';
import type { ChatMessage, GameRecord, SpellSlots } from '../../types';
import type { LevelUpChange } from './levelAdvancement';
import type { PendingLevelUp } from './levelUpTypes';

export function diffSpellSlotsSummary(before: SpellSlots, after: SpellSlots): string[] {
    const lines: string[] = [];
    const levels = new Set([
        ...Object.keys(before.byLevel),
        ...Object.keys(after.byLevel)
    ]);

    for (const lvl of [...levels].sort((a, b) => Number(a) - Number(b))) {
        const prev = before.byLevel[lvl]?.max ?? 0;
        const next = after.byLevel[lvl]?.max ?? 0;
        if (prev !== next) {
            const ord = lvl === '1' ? '1st' : lvl === '2' ? '2nd' : lvl === '3' ? '3rd' : `${lvl}th`;
            lines.push(`${ord} level ${prev} → ${next}`);
        }
    }
    return lines;
}

export function formatPendingLevelUpNarrative(change: LevelUpChange): string {
    return `${change.name} has earned enough experience to reach level ${change.toLevel}! Complete your level-up ceremony to continue.`;
}

function formatLevelUpCelebration(change: LevelUpChange): string {
    const parts: string[] = [];
    parts.push(
        `${change.name} advances to level ${change.toLevel}! Maximum hit points increase from ${change.hpBefore.max} to ${change.hpAfter.max} (current HP now ${change.hpAfter.current}).`
    );

    const slotLines = diffSpellSlotsSummary(change.spellSlotsBefore, change.spellSlotsAfter);
    if (slotLines.length > 0) {
        parts.push(`Spell slots: ${slotLines.join('; ')}.`);
    }

    parts.push('Well fought — the party grows stronger.');
    return parts.join(' ');
}

export function formatLevelUpNarrative(levelUps: LevelUpChange[]): string {
    if (levelUps.length === 0) return '';
    return levelUps.map(formatPendingLevelUpNarrative).join('\n\n');
}

export function formatLevelUpCelebrationNarrative(changes: LevelUpChange[]): string {
    if (changes.length === 0) return '';
    return changes.map(formatLevelUpCelebration).join('\n\n');
}

export function createLevelUpChatMessage(text: string, threadId: string): ChatMessage {
    return {
        id: crypto.randomUUID(),
        t: Date.now(),
        authorSlot: 'DM',
        kind: 'system',
        threadId,
        text
    };
}

export function appendLevelUpNarrative(
    game: GameRecord,
    threadId: string,
    levelUps: LevelUpChange[]
): ChatMessage | null {
    const text = formatLevelUpNarrative(levelUps);
    if (!text.trim()) return null;

    const message = createLevelUpChatMessage(text, threadId);
    appendChatMessage(game.dnd, message);
    return message;
}

export function appendLevelUpCelebrationNarrative(
    game: GameRecord,
    threadId: string,
    changes: LevelUpChange[]
): ChatMessage | null {
    const text = formatLevelUpCelebrationNarrative(changes);
    if (!text.trim()) return null;

    const message = createLevelUpChatMessage(text, threadId);
    appendChatMessage(game.dnd, message);
    return message;
}

export function pendingLevelUpEventPayload(
    sheetId: string,
    pending: PendingLevelUp,
    preview: LevelUpChange
) {
    return { sheetId, pending, preview };
}

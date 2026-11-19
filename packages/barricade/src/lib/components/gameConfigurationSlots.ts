import type { CreateGameSeat } from '#lib/GameApiClient.js';
import type { AiDifficulty } from '#lib/game/types.js';

export type LocalSlot = { kind: 'human' } | { kind: 'open' } | { kind: 'ai'; difficulty: AiDifficulty };

export function otherSlotIndex(slots: LocalSlot[]): 0 | 1 {
    return slots[0].kind === 'human' ? 1 : 0;
}

export function setOpponentMode(slots: LocalSlot[], mode: 'open' | 'ai'): LocalSlot[] {
    const i = otherSlotIndex(slots);
    const next = [...slots] as LocalSlot[];
    if (mode === 'open') next[i] = { kind: 'open' };
    else {
        const prev = next[i];
        const diff: AiDifficulty = prev.kind === 'ai' ? prev.difficulty : 'medium';
        next[i] = { kind: 'ai', difficulty: diff };
    }
    return next;
}

export function setAiDifficulty(slots: LocalSlot[], difficulty: AiDifficulty): LocalSlot[] {
    const i = otherSlotIndex(slots);
    if (slots[i].kind !== 'ai') return slots;
    const next = [...slots] as LocalSlot[];
    next[i] = { kind: 'ai', difficulty };
    return next;
}

export function buildCreateGameSeats(slots: LocalSlot[], playerName: string): CreateGameSeat[] {
    return slots.map(s => {
        if (s.kind === 'human') return { kind: 'human', name: playerName.trim() };
        if (s.kind === 'open') return { kind: 'open' };
        return { kind: 'ai', difficulty: s.difficulty };
    });
}

export function slotSummary(s: LocalSlot, playerName: string): string {
    if (s.kind === 'human') return playerName.trim() || 'You';
    if (s.kind === 'open') return 'Open seat';
    const label = s.difficulty === 'easy' ? 'Easy' : s.difficulty === 'hard' ? 'Hard' : 'Medium';
    return `AI (${label})`;
}

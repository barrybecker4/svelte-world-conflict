import type { Player } from './types';

/** Dark saturated validation hues — distinct from pastel player colors. */
export const VALIDATION_CORRECT_COLOR = '#15803d';
export const VALIDATION_WRONG_COLOR = '#b91c1c';

export function playerBySlot(players: Player[], slot: number): Player | undefined {
    return players.find(p => p.slotIndex === slot);
}

export function attributionSlot(
    givens: number[][],
    enteredBySlot: number[][] | null | undefined,
    row: number,
    col: number
): number | null {
    if (givens[row]?.[col]) return null;
    const slot = enteredBySlot?.[row]?.[col];
    if (slot === undefined || slot < 0) return null;
    return slot;
}

export function attributionTitle(
    playerName: string | undefined,
    conflictReason: string | undefined
): string | undefined {
    const parts: string[] = [];
    if (playerName) parts.push(`Entered by ${playerName}`);
    if (conflictReason) parts.push(conflictReason);
    return parts.length > 0 ? parts.join('. ') : undefined;
}

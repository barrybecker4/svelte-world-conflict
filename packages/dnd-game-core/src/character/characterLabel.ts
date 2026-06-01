import type { CharacterSheet } from '../types';

export function characterLabelForSlot(
    sheets: Record<string, CharacterSheet>,
    slot: number
): string {
    const sheet = sheets[String(slot)];
    if (!sheet) return `Player ${slot}`;
    return `${sheet.name} (${sheet.race} ${sheet.class}, slot ${slot})`;
}

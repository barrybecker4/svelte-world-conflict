import type { MatchMode, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { teamLabel } from '#lib/game/teams/teams.js';

function displayName(slot: PlayerSlot): string {
    if (slot.name) return slot.name;
    if (slot.type === 'AI') return `AI ${slot.slotIndex + 1}`;
    return `Player ${slot.slotIndex + 1}`;
}

/** Hover tip copy for an occupied spawn pad in Warfront config. */
export function spawnPadTooltipText(slot: PlayerSlot, matchMode: MatchMode): string {
    const name = displayName(slot);
    if (matchMode !== 'teams') return name;
    return `${name} · ${teamLabel(slot.teamId ?? slot.slotIndex)}`;
}

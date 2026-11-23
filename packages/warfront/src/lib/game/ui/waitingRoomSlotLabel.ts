import type { AiDifficulty, PendingGameData } from '#lib/game/entities/gameTypes.js';
import { resolveSlotTeamId, teamLabel } from '#lib/game/teams/teams.js';

const DIFFICULTY_LABELS: Record<AiDifficulty, string> = {
    weak: 'Weak',
    easy: 'Easy',
    medium: 'Medium',
    hard: 'Hard'
};

/** Waiting-room seat header: "Player 2 · Team B · Easy AI" (team only in Teams mode). */
export function waitingRoomSlotLabel(slotIndex: number, game: PendingGameData | null): string {
    const parts = [`Player ${slotIndex + 1}`];
    const config = game?.pendingConfiguration;
    const slot = config?.playerSlots.find(s => s.slotIndex === slotIndex);
    if (!slot) return parts[0]!;

    if (config?.settings?.matchMode === 'teams') {
        parts.push(teamLabel(resolveSlotTeamId(slot, 'teams')));
    }
    if (slot.type === 'AI' && slot.difficulty) {
        parts.push(`${DIFFICULTY_LABELS[slot.difficulty]} AI`);
    }
    return parts.join(' · ');
}

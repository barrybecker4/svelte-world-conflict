import type { GameRecord, Player } from './types.js';
import { getWordCountForSlot } from './redact.js';

function formatCount(count: number, singular: string, plural = `${singular}s`): string {
    return `${count} ${count === 1 ? singular : plural}`;
}

export type SidebarPlayerRow = {
    slotIndex: number;
    name: string;
    color: string;
    /** Primary score shown in the sidebar (points on results, word count while playing). */
    value: number;
    meta: string;
};

/** True when final scores are available and the sidebar should rank by points. */
export function shouldRankByPoints(game: GameRecord, isGameOver: boolean): boolean {
    return isGameOver || game.boggle.phase === 'RESULTS' || game.boggle.breakdown != null;
}

/**
 * Sidebar player rows for the info panel.
 * During play: seat order with word counts (points are not final until duplicates resolve).
 * On results: ranked by points descending.
 */
export function buildSidebarPlayerRows(
    game: GameRecord,
    players: Player[],
    isGameOver: boolean
): SidebarPlayerRow[] {
    const active = players.filter(p => p.name.trim());
    if (shouldRankByPoints(game, isGameOver)) {
        return active
            .map(player => {
                const value = game.boggle.scores[String(player.slotIndex)] ?? 0;
                return {
                    slotIndex: player.slotIndex,
                    name: player.name,
                    color: player.color,
                    value,
                    meta: `: ${formatCount(value, 'pt')}`
                };
            })
            .sort((a, b) => b.value - a.value || a.slotIndex - b.slotIndex);
    }

    return active
        .slice()
        .sort((a, b) => a.slotIndex - b.slotIndex)
        .map(player => {
            const value = getWordCountForSlot(game, player.slotIndex);
            return {
                slotIndex: player.slotIndex,
                name: player.name,
                color: player.color,
                value,
                meta: `: ${formatCount(value, 'word')}`
            };
        });
}

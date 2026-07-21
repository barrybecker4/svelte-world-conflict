import type { GameRecord, Player } from './types';

export interface PlayerGameSummaryRow {
    slotIndex: number;
    name: string;
    color: string;
    validClaims: number;
    invalidClaims: number;
    score: number;
    isWinner: boolean;
}

export function buildGameSummaryRows(game: GameRecord): PlayerGameSummaryRow[] {
    const winnerSet = new Set(game.matchwise.winnerSlots ?? []);
    const state = game.matchwise;
    const rows: PlayerGameSummaryRow[] = [];

    for (const player of game.players) {
        if (!player.name.trim()) continue;
        const key = String(player.slotIndex);
        rows.push({
            slotIndex: player.slotIndex,
            name: player.name,
            color: player.color,
            validClaims: state.validClaimsBySlot[key] ?? state.foundMatchesBySlot[key]?.length ?? 0,
            invalidClaims: state.invalidClaimsBySlot[key] ?? 0,
            score: state.scores[key] ?? 0,
            isWinner: winnerSet.has(player.slotIndex)
        });
    }

    rows.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    return rows;
}

export function formatWinnerHeadline(winners: Player[]): string {
    const names = winners.map(p => p.name).filter(Boolean);
    if (names.length === 0) return 'Game over';
    if (names.length === 1) return `${names[0]} wins!`;
    if (names.length === 2) return `Tie between ${names[0]} and ${names[1]}!`;
    const last = names[names.length - 1];
    return `Tie between ${names.slice(0, -1).join(', ')}, and ${last}!`;
}

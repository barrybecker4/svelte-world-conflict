import { BLANK_GLYPH } from './constants';
import type { EndgameSummary, GameRecord, Player } from './types';

export interface EndgameSummaryRow {
    slotIndex: number;
    name: string;
    color: string;
    rackPoints: number;
    rackDisplay: string;
    scoreBefore: number;
    scoreDelta: number;
    scoreAfter: number;
    isWinner: boolean;
}

export function formatWinnerHeadline(winners: Player[]): string {
    const names = winners.map(p => p.name).filter(Boolean);
    if (names.length === 0) return 'Game over';
    if (names.length === 1) return `${names[0]} wins!`;
    if (names.length === 2) return `Tie between ${names[0]} and ${names[1]}!`;
    const last = names[names.length - 1];
    return `Tie between ${names.slice(0, -1).join(', ')}, and ${last}!`;
}

export function formatRackLetters(letters: string[]): string {
    if (letters.length === 0) return '—';
    return letters.map(l => (l === ' ' || l === '?' ? BLANK_GLYPH : l)).join(' ');
}

export function formatScoreDelta(delta: number): string {
    if (delta > 0) return `+${delta}`;
    return String(delta);
}

export function describeEndReason(game: GameRecord, summary: EndgameSummary): string {
    if (summary.reason === 'went_out') {
        const name =
            game.players.find(p => p.slotIndex === summary.wentOutSlot)?.name?.trim() ||
            'A player';
        return (
            `${name} went out. The face value of tiles left on other players' racks was ` +
            `subtracted from their scores and added to ${name}.`
        );
    }

    if (summary.reason === 'no_legal_plays') {
        return (
            'The bag was empty and no player had a legal play. Each player lost the face value ' +
            'of tiles left on their rack — scores can go negative when unplayed tiles are worth ' +
            'more than points scored.'
        );
    }

    const { timeoutCount, passCount } = summary;
    const total = timeoutCount + passCount;
    let how: string;
    if (total > 0 && timeoutCount === total) {
        how =
            total === 1
                ? 'a timeout with no further plays'
                : 'every player timed out in a row';
    } else if (timeoutCount > 0) {
        how = 'a full round of passes and timeouts';
    } else {
        how = 'a full round of passes';
    }

    return (
        `The game ended after ${how}. Each player lost the face value of tiles left on ` +
        `their rack — scores can go negative when unplayed tiles are worth more than points scored.`
    );
}

export function buildEndgameSummaryRows(game: GameRecord): EndgameSummaryRow[] {
    const winnerSet = new Set(game.babble.winners ?? []);
    const summary = game.babble.endSummary;
    const rows: EndgameSummaryRow[] = [];

    if (summary) {
        for (const adj of summary.adjustments) {
            const player = game.players.find(p => p.slotIndex === adj.slotIndex);
            if (!player?.name.trim()) continue;
            rows.push({
                slotIndex: adj.slotIndex,
                name: player.name,
                color: player.color,
                rackPoints: adj.rackPoints,
                rackDisplay: formatRackLetters(adj.rackLetters),
                scoreBefore: adj.scoreBefore,
                scoreDelta: adj.scoreDelta,
                scoreAfter: adj.scoreAfter,
                isWinner: winnerSet.has(adj.slotIndex)
            });
        }
    } else {
        for (const player of game.players) {
            if (!player.name.trim()) continue;
            const score = game.babble.scores[String(player.slotIndex)] ?? 0;
            rows.push({
                slotIndex: player.slotIndex,
                name: player.name,
                color: player.color,
                rackPoints: 0,
                rackDisplay: '—',
                scoreBefore: score,
                scoreDelta: 0,
                scoreAfter: score,
                isWinner: winnerSet.has(player.slotIndex)
            });
        }
    }

    rows.sort((a, b) => b.scoreAfter - a.scoreAfter || a.name.localeCompare(b.name));
    return rows;
}

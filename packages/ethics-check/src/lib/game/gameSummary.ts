import { SOUNDS, type SoundType } from '#lib/client/audio/sounds.js';
import type { GameRecord } from './types.js';

export type GameOverOutcome = 'victory' | 'defeat' | 'ended';

export interface PlayerGameSummaryRow {
    slotIndex: number;
    name: string;
    color: string;
    cardsLeft: number;
    matches: number;
    isWinner: boolean;
}

function handCount(hands: GameRecord['ethicsState']['hands'], slot: number): number {
    const hand = hands[String(slot)] as string[] | { count: number } | undefined;
    if (Array.isArray(hand)) return hand.length;
    if (hand && typeof hand === 'object' && 'count' in hand) return hand.count;
    return 0;
}

export function buildGameSummaryRows(game: GameRecord): PlayerGameSummaryRow[] {
    const winnerSlot = game.ethicsState.winnerSlot;
    const rows: PlayerGameSummaryRow[] = [];

    for (const player of game.players) {
        if (!player.name.trim()) continue;
        const matches = game.ethicsState.turnLog.filter(
            entry => entry.askingSlot === player.slotIndex && entry.matched
        ).length;
        rows.push({
            slotIndex: player.slotIndex,
            name: player.name,
            color: player.color,
            cardsLeft: handCount(game.ethicsState.hands, player.slotIndex),
            matches,
            isWinner: winnerSlot !== null && winnerSlot === player.slotIndex
        });
    }

    rows.sort((a, b) => {
        if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
        if (a.cardsLeft !== b.cardsLeft) return a.cardsLeft - b.cardsLeft;
        return a.name.localeCompare(b.name);
    });
    return rows;
}

export function winnerName(game: GameRecord): string | null {
    const slot = game.ethicsState.winnerSlot;
    if (slot === null) return null;
    return game.players.find(p => p.slotIndex === slot)?.name.trim() || `P${slot}`;
}

export function gameOverOutcome(game: GameRecord, mySlot: number | null): GameOverOutcome {
    if (game.ethicsState.endedByLeave || game.ethicsState.winnerSlot === null) return 'ended';
    if (mySlot !== null && mySlot === game.ethicsState.winnerSlot) return 'victory';
    return 'defeat';
}

export function formatGameOverHeadline(game: GameRecord, mySlot: number | null): string {
    const outcome = gameOverOutcome(game, mySlot);
    if (outcome === 'ended') return 'Match ended';
    if (outcome === 'victory') return 'You win!';
    const name = winnerName(game);
    return name ? `${name} wins!` : 'Game over';
}

export function formatGameOverReason(game: GameRecord, mySlot: number | null): string {
    if (game.ethicsState.endedByLeave || game.ethicsState.winnerSlot === null) {
        return 'A player left and too few people remained to continue.';
    }
    if (mySlot !== null && mySlot === game.ethicsState.winnerSlot) {
        return 'You emptied your hand after a matching Reply.';
    }
    const name = winnerName(game) ?? 'The winner';
    return `${name} emptied their hand after a matching Reply.`;
}

export function gameOverFanfare(game: GameRecord, mySlot: number | null): SoundType | null {
    const outcome = gameOverOutcome(game, mySlot);
    if (outcome === 'ended') return null;
    return outcome === 'victory' ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST;
}

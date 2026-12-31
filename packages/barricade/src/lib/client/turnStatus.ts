import { seatColorName } from '#lib/game/constants.js';
import type { BarricadeState, GameRecord } from '#lib/game/types.js';

export function formatTurnStatus(
    state: BarricadeState,
    players: GameRecord['players'],
    mySlotIndex: number | null
): string {
    if (state.winner !== null) {
        const winner = players.find(p => p.slotIndex === state.winner);
        return `${winner?.name ?? 'Player'} wins`;
    }
    const actor = players.find(p => p.slotIndex === state.currentPlayer);
    const name = actor?.name || seatColorName(state.currentPlayer);
    if (state.phase === 'wall') {
        if (mySlotIndex === state.currentPlayer) {
            return `${name} places a wall. Press Escape to skip the wall and end your turn.`;
        }
        return `${name} places a wall`;
    }
    return `${name}'s turn to move a pawn and place a wall`;
}

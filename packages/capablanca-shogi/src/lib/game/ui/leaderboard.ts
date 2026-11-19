import type { CSCState, Player, Player_ } from '#lib/game/types.js';
import { PIECE_VALUES } from '#lib/game/ai/evaluation.js';

/** Sum of PIECE_VALUES over the pieces a player has captured and holds in hand. */
export function computeCapturedValue(state: CSCState, player: Player): number {
    let total = 0;

    for (const type of state.captures[player]) {
        total += PIECE_VALUES[type];
    }

    return total;
}

export interface LeaderboardPlayer extends Player_ {
    captured: number;
}

export function sortPlayersByCaptured(players: Player_[], state: CSCState): LeaderboardPlayer[] {
    return [...players]
        .map(p => ({ ...p, captured: computeCapturedValue(state, p.slotIndex as Player) }))
        .sort((a, b) => {
            if (b.captured !== a.captured) return b.captured - a.captured;
            return a.slotIndex - b.slotIndex;
        });
}

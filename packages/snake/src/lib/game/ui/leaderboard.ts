import type { SnakeState } from '#lib/game/entities/gameTypes.js';
import { lengthInWidths } from '#lib/game/settings/resolveSettings.js';

export interface LeaderboardRow {
    slotIndex: number;
    name: string;
    color: string;
    alive: boolean;
    lengthWidths: number;
    roundWins: number;
    peakWidths: number;
}

export function buildLeaderboard(state: SnakeState): LeaderboardRow[] {
    const thickness = state.gameplaySettings.snakeThickness;
    return state.players
        .map(player => {
            const snake = state.snakes[player.slotIndex];
            return {
                slotIndex: player.slotIndex,
                name: player.name,
                color: player.color,
                alive: !!snake?.alive,
                lengthWidths: lengthInWidths(snake?.length ?? 0, thickness),
                roundWins: state.roundWins[player.slotIndex] ?? 0,
                peakWidths: lengthInWidths(state.peakLength[player.slotIndex] ?? 0, thickness)
            };
        })
        .sort((a, b) => b.roundWins - a.roundWins || b.peakWidths - a.peakWidths);
}

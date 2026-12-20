import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { Player, SnakeEntity, SnakeState } from '#lib/game/entities/gameTypes.js';
import { ensureFoodCount } from './food';
import { noteRoundProgress, stalemateLimitTicks, ticksSinceProgress } from './progress';

function spawnPositions(
    count: number,
    width: number,
    height: number
): Array<{ x: number; y: number; heading: number }> {
    const margin = Math.min(width, height) * 0.15;
    const positions: Array<{ x: number; y: number; heading: number }> = [];
    for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0.5 : i / (count - 1);
        const x = margin + t * (width - margin * 2);
        const y = height * (0.35 + (i % 2) * 0.3);
        const heading = i % 2 === 0 ? 0 : Math.PI;
        positions.push({ x, y, heading });
    }
    return positions;
}

export function createSnakeEntity(
    player: Player,
    x: number,
    y: number,
    heading: number,
    thickness: number
): SnakeEntity {
    const startLen = SNAKE_CONSTANTS.START_LENGTH_WIDTHS * thickness;
    const tailX = x - Math.cos(heading) * startLen;
    const tailY = y - Math.sin(heading) * startLen;
    return {
        slotIndex: player.slotIndex,
        path: [
            { x, y },
            { x: tailX, y: tailY }
        ],
        heading,
        length: startLen,
        alive: true,
        fadeTicksRemaining: 0
    };
}

export function resetRoundSnakes(state: SnakeState): void {
    const { snakeThickness: thickness, arenaWidth: w, arenaHeight: h } = state.gameplaySettings;
    const players = state.players;
    const spawns = spawnPositions(players.length, w, h);
    state.snakes = {};
    state.eliminated = [];
    state.deathInfo = {};
    state.foods = [];
    state.roundWinnerId = undefined;
    noteRoundProgress(state);

    players.forEach((player, i) => {
        const spawn = spawns[i] ?? spawns[0]!;
        state.snakes[player.slotIndex] = createSnakeEntity(
            player,
            spawn.x,
            spawn.y,
            spawn.heading,
            thickness
        );
        const peak = state.peakLength[player.slotIndex] ?? 0;
        const startLen = SNAKE_CONSTANTS.START_LENGTH_WIDTHS * thickness;
        if (startLen > peak) {
            state.peakLength[player.slotIndex] = startLen;
        }
    });

    ensureFoodCount(state);
}

export function livingSnakes(state: SnakeState): SnakeEntity[] {
    return Object.values(state.snakes).filter(s => s.alive);
}

/** Longest living snake wins a no-progress stalemate (peak length, then slot). */
export function pickStalemateWinner(state: SnakeState): number | undefined {
    const living = livingSnakes(state);
    if (living.length === 0) return undefined;

    living.sort((a, b) => {
        if (b.length !== a.length) return b.length - a.length;
        const peakA = state.peakLength[a.slotIndex] ?? 0;
        const peakB = state.peakLength[b.slotIndex] ?? 0;
        if (peakB !== peakA) return peakB - peakA;
        return a.slotIndex - b.slotIndex;
    });
    return living[0]!.slotIndex;
}

export function checkRoundEnd(state: SnakeState): void {
    if (state.phase !== 'playing') return;

    const living = livingSnakes(state);
    const humanOrAiCount = state.players.length;

    if (humanOrAiCount === 1) {
        if (living.length === 0) {
            endRound(state, undefined);
        }
        return;
    }

    if (living.length <= 1) {
        endRound(state, living[0]?.slotIndex);
        return;
    }

    // ≥2 alive with no deaths or growth for too long → award longest (AI orbits).
    if (ticksSinceProgress(state) >= stalemateLimitTicks()) {
        endRound(state, pickStalemateWinner(state));
    }
}

function endRound(state: SnakeState, winnerId: number | undefined): void {
    state.roundWinnerId = winnerId;
    if (winnerId !== undefined) {
        state.roundWins[winnerId] = (state.roundWins[winnerId] ?? 0) + 1;
    }

    if (state.roundNumber >= state.totalRounds) {
        finishMatch(state);
        return;
    }

    state.phase = 'interstitial';
    state.interstitialTicksRemaining =
        SNAKE_CONSTANTS.INTERSTITIAL_SECONDS * SNAKE_CONSTANTS.TICK_RATE_HZ;
}

function finishMatch(state: SnakeState): void {
    state.phase = 'finished';
    state.interstitialTicksRemaining = 0;

    let bestWins = -1;
    for (const player of state.players) {
        const wins = state.roundWins[player.slotIndex] ?? 0;
        if (wins > bestWins) bestWins = wins;
    }

    let winners = state.players
        .filter(p => (state.roundWins[p.slotIndex] ?? 0) === bestWins)
        .map(p => p.slotIndex);

    if (winners.length > 1) {
        let bestPeak = -1;
        for (const id of winners) {
            const peak = state.peakLength[id] ?? 0;
            if (peak > bestPeak) bestPeak = peak;
        }
        const byPeak = winners.filter(id => (state.peakLength[id] ?? 0) === bestPeak);
        winners = byPeak;
    }

    state.matchWinnerIds = winners;
}

export function advanceFromInterstitial(state: SnakeState): void {
    state.roundNumber += 1;
    resetRoundSnakes(state);
    state.phase = 'countdown';
    state.countdownTicksRemaining =
        SNAKE_CONSTANTS.COUNTDOWN_SECONDS * SNAKE_CONSTANTS.TICK_RATE_HZ;
}

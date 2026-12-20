import type { SnakeState } from '#lib/game/entities/gameTypes.js';

function round(n: number, digits: number): number {
    const f = 10 ** digits;
    return Math.round(n * f) / f;
}

function djb2(input: string): string {
    let hash = 5381;
    for (let i = 0; i < input.length; i++) {
        hash = (hash * 33) ^ input.charCodeAt(i);
    }
    return (hash >>> 0).toString(16);
}

/**
 * Compact deterministic fingerprint for client-drive checksum / finish verify.
 * Uses rounded floats so tiny float noise does not false-positive.
 */
export function hashSnakeState(state: SnakeState): string {
    const snakes = Object.keys(state.snakes)
        .map(Number)
        .sort((a, b) => a - b)
        .map(slot => {
            const snake = state.snakes[slot]!;
            const head = snake.path[0];
            return {
                slot,
                alive: snake.alive,
                heading: round(snake.heading, 5),
                length: round(snake.length, 3),
                pathLen: snake.path.length,
                head: head ? { x: round(head.x, 2), y: round(head.y, 2) } : null,
                aiTurnCooldown: snake.aiTurnCooldown ?? null,
                aiCommitDir: snake.aiCommitDir ?? null
            };
        });

    const foods = [...state.foods]
        .sort((a, b) => a.id - b.id)
        .map(f => ({ id: f.id, x: round(f.x, 2), y: round(f.y, 2), kind: f.kind }));

    const payload = JSON.stringify({
        phase: state.phase,
        tick: state.tick,
        actionSeq: state.actionSeq,
        roundNumber: state.roundNumber,
        countdownTicksRemaining: state.countdownTicksRemaining,
        interstitialTicksRemaining: state.interstitialTicksRemaining,
        eliminated: state.eliminated,
        roundWins: state.roundWins,
        peakLength: state.peakLength,
        roundWinnerId: state.roundWinnerId ?? null,
        matchWinnerIds: state.matchWinnerIds ?? null,
        endReason: state.endReason ?? null,
        lastProgressTick: state.lastProgressTick,
        nextFoodId: state.nextFoodId,
        rngState: state.rngState,
        snakes,
        foods
    });

    return djb2(payload);
}

import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { GameSettings, Player, SnakeState } from '#lib/game/entities/gameTypes.js';
import { clampGameSettings, resolveGameplaySettings } from '#lib/game/settings/resolveSettings.js';
import { resetRoundSnakes } from '#lib/game/simulation/rounds.js';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';

export function createInitialState(
    gameId: string,
    players: Player[],
    settings?: Partial<GameSettings>
): SnakeState {
    const clamped = clampGameSettings(settings ?? {});
    const gameplaySettings = resolveGameplaySettings(clamped);
    const rngSeed = `sn-${gameId}`;
    const rng = new RandomNumberGenerator(rngSeed);
    const rngSaved = rng.getState();

    const roundWins: Record<number, number> = {};
    const peakLength: Record<number, number> = {};
    for (const p of players) {
        roundWins[p.slotIndex] = 0;
        peakLength[p.slotIndex] = 0;
    }

    const state: SnakeState = {
        gameId,
        phase: 'countdown',
        gameplaySettings,
        countdownTicksRemaining:
            SNAKE_CONSTANTS.COUNTDOWN_SECONDS * SNAKE_CONSTANTS.TICK_RATE_HZ,
        interstitialTicksRemaining: 0,
        arenaWidth: gameplaySettings.arenaWidth,
        arenaHeight: gameplaySettings.arenaHeight,
        players,
        snakes: {},
        foods: [],
        nextFoodId: 1,
        eliminated: [],
        deathInfo: {},
        roundNumber: 1,
        totalRounds: gameplaySettings.totalRounds,
        roundWins,
        peakLength,
        lastProgressTick: 0,
        tick: 0,
        rngSeed: rngSaved.seed,
        rngState: rngSaved.state,
        actionSeq: 0
    };

    resetRoundSnakes(state);
    return state;
}

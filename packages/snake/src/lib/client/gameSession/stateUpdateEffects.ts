import type { DeathInfo, SnakeState } from '$lib/game/entities/gameTypes';
import { countdownSecond, didPhaseJustFinish } from './phaseUi';

export interface SnakeCrashSpawn {
    x: number;
    y: number;
    color: string;
    thickness: number;
}

export interface StateUpdateEffects {
    justFinished: boolean;
    foodEaten: number;
    wallDeaths: number;
    selfDeaths: number;
    snakeCrashes: SnakeCrashSpawn[];
    countdownTick: boolean;
    roundStarted: boolean;
    roundEnded: boolean;
}

function countFoodEaten(prevState: SnakeState, newState: SnakeState): number {
    const nextIds = new Set(newState.foods.map(f => f.id));
    let eaten = 0;
    for (const food of prevState.foods) {
        if (!nextIds.has(food.id)) eaten += 1;
    }
    return eaten;
}

function playerColor(state: SnakeState, slotIndex: number): string {
    return state.players.find(p => p.slotIndex === slotIndex)?.color ?? '#f8fafc';
}

function requireDeathInfo(state: SnakeState, slotIndex: number): DeathInfo {
    const info = state.deathInfo[slotIndex];
    if (!info) {
        throw new Error(`Missing deathInfo for eliminated slot ${slotIndex}`);
    }
    return info;
}

function pruneStaleEliminations(seenEliminated: Set<number>, stillEliminated: Set<number>): void {
    for (const id of [...seenEliminated]) {
        if (!stillEliminated.has(id)) seenEliminated.delete(id);
    }
}

function collectNewDeathEffects(
    state: SnakeState,
    seenEliminated: Set<number>
): Pick<StateUpdateEffects, 'wallDeaths' | 'selfDeaths' | 'snakeCrashes'> {
    let wallDeaths = 0;
    let selfDeaths = 0;
    const snakeCrashes: SnakeCrashSpawn[] = [];
    const thickness = state.gameplaySettings.snakeThickness;

    for (const id of state.eliminated) {
        if (seenEliminated.has(id)) continue;
        seenEliminated.add(id);

        const info = requireDeathInfo(state, id);
        if (info.cause === 'wall') {
            wallDeaths += 1;
        } else if (info.cause === 'snake') {
            snakeCrashes.push({
                x: info.x,
                y: info.y,
                color: playerColor(state, id),
                thickness
            });
        } else {
            selfDeaths += 1;
        }
    }

    return { wallDeaths, selfDeaths, snakeCrashes };
}

export function computeStateUpdateEffects(
    prevState: SnakeState,
    newState: SnakeState,
    seenEliminated: Set<number>
): StateUpdateEffects {
    // Round reset clears `eliminated`; drop stale ids so later-round deaths still fire SFX.
    pruneStaleEliminations(seenEliminated, new Set(newState.eliminated));
    const deaths = collectNewDeathEffects(newState, seenEliminated);

    const prevSecond = countdownSecond(prevState.phase, prevState.countdownTicksRemaining);
    const nextSecond = countdownSecond(newState.phase, newState.countdownTicksRemaining);

    return {
        justFinished: didPhaseJustFinish(prevState.phase, newState.phase),
        foodEaten: countFoodEaten(prevState, newState),
        ...deaths,
        countdownTick: prevSecond !== null && nextSecond !== null && nextSecond < prevSecond,
        roundStarted: prevState.phase === 'countdown' && newState.phase === 'playing',
        roundEnded: prevState.phase === 'playing' && newState.phase === 'interstitial'
    };
}

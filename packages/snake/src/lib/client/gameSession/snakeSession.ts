import { SNAKE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { GamePhase } from '$lib/game/constants/gameConstants';
import type { DeathCause, SnakeEntity, SnakeState } from '$lib/game/entities/gameTypes';

export function isPlayerSpectating(
    localSlotIndex: number | null,
    snakes: Record<number, SnakeEntity>
): boolean {
    if (localSlotIndex === null) return false;
    const snake = snakes[localSlotIndex];
    return snake !== undefined && !snake.alive;
}

export function formatCountdownText(phase: GamePhase, countdownTicksRemaining: number): string {
    if (phase === 'interstitial') return 'Next round…';
    if (phase !== 'countdown') return '';
    if (countdownTicksRemaining <= 0) return 'GO!';
    const seconds = Math.ceil(countdownTicksRemaining / SNAKE_CONSTANTS.TICK_RATE_HZ);
    return String(seconds);
}

export function didPhaseJustFinish(prevPhase: GamePhase, newPhase: GamePhase): boolean {
    return newPhase === 'finished' && prevPhase !== 'finished';
}

export interface ConnectRoomResult {
    roomError: string | null;
}

export async function connectSnakeRoom(options: {
    gameId: string;
    connectRoom: (gameId: string, localSlotIndex: number | null) => Promise<void>;
    isRoomConnected: () => boolean;
    localSlotIndex: number | null;
}): Promise<ConnectRoomResult> {
    try {
        await options.connectRoom(options.gameId, options.localSlotIndex);
    } catch (error) {
        return {
            roomError: `Room WebSocket connect failed: ${error instanceof Error ? error.message : 'unknown error'}`
        };
    }

    if (!options.isRoomConnected()) {
        return {
            roomError:
                'Not connected to room worker (localhost:8794). Run npm run dev from packages/snake and confirm the ROOM process is up.'
        };
    }

    return { roomError: null };
}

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

function countdownSecond(phase: GamePhase, ticksRemaining: number): number | null {
    if (phase !== 'countdown' || ticksRemaining <= 0) return null;
    return Math.ceil(ticksRemaining / SNAKE_CONSTANTS.TICK_RATE_HZ);
}

function countFoodEaten(prevState: SnakeState, newState: SnakeState): number {
    const nextIds = new Set(newState.foods.map(f => f.id));
    let eaten = 0;
    for (const food of prevState.foods) {
        if (!nextIds.has(food.id)) eaten += 1;
    }
    return eaten;
}

/** Fallback when older snapshots lack deathInfo. */
function inferDeathCauseFallback(state: SnakeState, slotIndex: number): DeathCause {
    if (state.gameplaySettings.wrapBoard) return 'self';
    const snake = state.snakes[slotIndex];
    const head = snake?.path[0];
    if (!head) return 'self';

    const r = state.gameplaySettings.snakeThickness / 2;
    const margin = r + state.gameplaySettings.snakeThickness * 0.35;
    const { arenaWidth: w, arenaHeight: h } = state.gameplaySettings;
    const nearWall =
        head.x <= margin || head.x >= w - margin || head.y <= margin || head.y >= h - margin;
    return nearWall ? 'wall' : 'self';
}

function playerColor(state: SnakeState, slotIndex: number): string {
    return state.players.find(p => p.slotIndex === slotIndex)?.color ?? '#f8fafc';
}

export function computeStateUpdateEffects(
    prevState: SnakeState,
    newState: SnakeState,
    seenEliminated: Set<number>
): StateUpdateEffects {
    let wallDeaths = 0;
    let selfDeaths = 0;
    const snakeCrashes: SnakeCrashSpawn[] = [];
    const thickness = newState.gameplaySettings.snakeThickness;

    for (const id of newState.eliminated) {
        if (seenEliminated.has(id)) continue;
        seenEliminated.add(id);

        const info = newState.deathInfo?.[id];
        const cause = info?.cause ?? inferDeathCauseFallback(newState, id);
        const head = newState.snakes[id]?.path[0];
        const x = info?.x ?? head?.x ?? 0;
        const y = info?.y ?? head?.y ?? 0;

        if (cause === 'wall') {
            wallDeaths += 1;
        } else if (cause === 'snake') {
            snakeCrashes.push({
                x,
                y,
                color: playerColor(newState, id),
                thickness
            });
        } else {
            selfDeaths += 1;
        }
    }

    const prevSecond = countdownSecond(prevState.phase, prevState.countdownTicksRemaining);
    const nextSecond = countdownSecond(newState.phase, newState.countdownTicksRemaining);

    return {
        justFinished: didPhaseJustFinish(prevState.phase, newState.phase),
        foodEaten: countFoodEaten(prevState, newState),
        wallDeaths,
        selfDeaths,
        snakeCrashes,
        countdownTick:
            prevSecond !== null && nextSecond !== null && nextSecond < prevSecond,
        roundStarted: prevState.phase === 'countdown' && newState.phase === 'playing',
        roundEnded: prevState.phase === 'playing' && newState.phase === 'interstitial'
    };
}

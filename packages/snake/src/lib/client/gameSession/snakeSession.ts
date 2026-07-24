import { SNAKE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { GamePhase } from '$lib/game/constants/gameConstants';
import type { SnakeEntity, SnakeState } from '$lib/game/entities/gameTypes';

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

export function computeStateUpdateEffects(
    prevState: SnakeState,
    newState: SnakeState,
    seenEliminated: Set<number>
): { justFinished: boolean; newDeaths: number } {
    let newDeaths = 0;
    for (const id of newState.eliminated) {
        if (!seenEliminated.has(id)) {
            seenEliminated.add(id);
            newDeaths++;
        }
    }
    return {
        justFinished: didPhaseJustFinish(prevState.phase, newState.phase),
        newDeaths
    };
}

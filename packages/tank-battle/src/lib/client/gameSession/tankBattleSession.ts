import type { GamePhase } from '$lib/game/constants/gameConstants';
import type { TankBattleState, TankState } from '$lib/game/entities/gameTypes';
import type { ExplosionSpawn } from '$lib/game/rendering/drawExplosion';
import { collectNewEliminationExplosions } from '$lib/game/rendering/explosionSpawns';

export function isPlayerSpectating(
    localSlotIndex: number | null,
    tanks: Record<number, TankState>
): boolean {
    if (localSlotIndex === null) return false;
    const tank = tanks[localSlotIndex];
    return tank !== undefined && !tank.alive;
}

export function formatCountdownText(
    phase: GamePhase,
    countdownEndsAt: number | undefined,
    clockMs: number
): string {
    if (phase !== 'countdown' || !countdownEndsAt) return '';
    const remaining = Math.ceil((countdownEndsAt - clockMs) / 1000);
    if (remaining > 0) return String(remaining);
    return 'GO!';
}

export function didPhaseJustFinish(prevPhase: GamePhase, newPhase: GamePhase): boolean {
    return newPhase === 'finished' && prevPhase !== 'finished';
}

export interface StateUpdateEffects {
    playFireSound: boolean;
    newExplosions: ExplosionSpawn[];
    justFinished: boolean;
}

export function computeStateUpdateEffects(
    prevState: { phase: GamePhase; bullets: { length: number } },
    newState: TankBattleState,
    seenEliminated: Set<number>
): StateUpdateEffects {
    return {
        playFireSound: newState.bullets.length > prevState.bullets.length,
        newExplosions: collectNewEliminationExplosions(newState, seenEliminated),
        justFinished: didPhaseJustFinish(prevState.phase, newState.phase)
    };
}

export interface ConnectRoomResult {
    roomError: string | null;
}

export async function connectTankBattleRoom(options: {
    gameId: string;
    loadGame: (gameId: string) => Promise<unknown>;
    connectRoom: (gameId: string, localSlotIndex: number | null) => Promise<void>;
    isRoomConnected: () => boolean;
    localSlotIndex: number | null;
}): Promise<ConnectRoomResult> {
    try {
        await options.loadGame(options.gameId);
    } catch (error) {
        return {
            roomError: `Failed to load game: ${error instanceof Error ? error.message : 'unknown error'}`
        };
    }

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
                'Not connected to room worker (localhost:8789). Run npm run dev from packages/tank-battle and confirm the ROOM process is up.'
        };
    }

    return { roomError: null };
}

import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { GamePhase } from '$lib/game/constants/gameConstants';
import type { TankBattleState, TankState } from '$lib/game/entities/gameTypes';
import type { ExplosionSpawn } from '$lib/game/rendering/drawExplosion';
import type { ImpactSpawn } from '$lib/game/rendering/drawImpact';
import { collectNewEliminationExplosions } from '$lib/game/rendering/explosionSpawns';

export function isPlayerSpectating(localSlotIndex: number | null, tanks: Record<number, TankState>): boolean {
    if (localSlotIndex === null) return false;
    const tank = tanks[localSlotIndex];
    return tank !== undefined && !tank.alive;
}

export function formatCountdownText(phase: GamePhase, countdownTicksRemaining: number): string {
    if (phase !== 'countdown') return '';
    if (countdownTicksRemaining <= 0) return 'GO!';
    const seconds = Math.ceil(countdownTicksRemaining / TANK_BATTLE_CONSTANTS.TICK_RATE_HZ);
    return String(seconds);
}

export function didPhaseJustFinish(prevPhase: GamePhase, newPhase: GamePhase): boolean {
    return newPhase === 'finished' && prevPhase !== 'finished';
}

/**
 * gameUpdate carries the server tick as a sequence number. A stale update (lower tick
 * than what's already applied) should be dropped rather than rewinding rendering.
 * Resign-triggered finishes reuse the current tick (no new simulation step), so equal
 * ticks must still pass through.
 */
export function isStaleStateUpdate(latestTick: number, newTick: number): boolean {
    return newTick < latestTick;
}

export interface StateUpdateEffects {
    playFireSound: boolean;
    newExplosions: ExplosionSpawn[];
    newImpacts: ImpactSpawn[];
    justFinished: boolean;
}

function collectHitImpacts(prevState: TankBattleState, newState: TankBattleState): ImpactSpawn[] {
    const impacts: ImpactSpawn[] = [];

    for (const player of newState.players) {
        const slot = player.slotIndex;
        const prevTank = prevState.tanks[slot];
        const newTank = newState.tanks[slot];
        if (prevTank && newTank && newTank.alive && newTank.health < prevTank.health) {
            impacts.push({ x: newTank.x, y: newTank.y, kind: 'tank', color: player.color });
        }
    }

    const prevWallMap = new Map(prevState.walls.map(w => [w.id, w]));
    for (const wall of newState.walls) {
        const prev = prevWallMap.get(wall.id);
        if (prev && (wall.health < prev.health || (!prev.destroyed && wall.destroyed))) {
            impacts.push({
                x: wall.x + wall.width / 2,
                y: wall.y + wall.height / 2,
                kind: 'block',
                color: '#8b7355'
            });
        }
    }

    return impacts;
}

export function computeStateUpdateEffects(
    prevState: TankBattleState,
    newState: TankBattleState,
    seenEliminated: Set<number>
): StateUpdateEffects {
    return {
        playFireSound: newState.bullets.length > prevState.bullets.length,
        newExplosions: collectNewEliminationExplosions(newState, seenEliminated),
        newImpacts: collectHitImpacts(prevState, newState),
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

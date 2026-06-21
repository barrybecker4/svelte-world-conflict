import type { GamePhase } from '$lib/game/constants/gameConstants';
import type { BulletState, TankBattleState, TankState } from '$lib/game/entities/gameTypes';
import type { ExplosionSpawn } from '$lib/game/rendering/drawExplosion';
import type { ImpactSpawn } from '$lib/game/rendering/drawImpact';
import { collectNewEliminationExplosions } from '$lib/game/rendering/explosionSpawns';
import type { PositionSnapshot } from '$lib/client/interpolation/snapshotInterpolation';

export function isPlayerSpectating(localSlotIndex: number | null, tanks: Record<number, TankState>): boolean {
    if (localSlotIndex === null) return false;
    const tank = tanks[localSlotIndex];
    return tank !== undefined && !tank.alive;
}

export function formatCountdownText(phase: GamePhase, countdownEndsAt: number | undefined, clockMs: number): string {
    if (phase !== 'countdown' || !countdownEndsAt) return '';
    const remaining = Math.ceil((countdownEndsAt - clockMs) / 1000);
    if (remaining > 0) return String(remaining);
    return 'GO!';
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

/**
 * Merges the latest event snapshot (health/alive/phase/walls — from gameUpdate) with the
 * latest interpolated position snapshot (tank/bullet motion — from positionUpdate) into a
 * full TankBattleState for rendering. Bullets not present in the position snapshot are
 * dropped; bullets present there but not yet known to the event snapshot (rare connection-
 * timing race) get placeholder metadata, which is safe since rendering only reads x/y.
 */
export function mergeDisplayState(eventState: TankBattleState, position: PositionSnapshot): TankBattleState {
    const tanks: Record<number, TankState> = {};
    for (const [slotStr, tank] of Object.entries(eventState.tanks)) {
        const slot = Number(slotStr);
        const pos = position.tanks[slot];
        tanks[slot] = pos ? { ...tank, x: pos.x, y: pos.y, angle: pos.angle, vx: pos.vx, vy: pos.vy } : { ...tank };
    }

    const eventBulletsById = new Map(eventState.bullets.map(b => [b.id, b]));
    const bullets: BulletState[] = position.bullets.map(b => {
        const existing = eventBulletsById.get(b.id);
        return existing
            ? { ...existing, x: b.x, y: b.y }
            : { id: b.id, x: b.x, y: b.y, vx: 0, vy: 0, ownerId: 0, age: 0 };
    });

    return { ...eventState, tanks, bullets };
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

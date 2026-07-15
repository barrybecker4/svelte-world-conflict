import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { GamePhase } from '$lib/game/constants/gameConstants';
import type { SpaceWarState, ShipState } from '$lib/game/entities/gameTypes';

export function isPlayerSpectating(localSlotIndex: number | null, ships: Record<number, ShipState>): boolean {
    if (localSlotIndex === null) return false;
    const ship = ships[localSlotIndex];
    return ship !== undefined && (!ship.alive || ship.respawnTicksRemaining > 0);
}

export function formatCountdownText(phase: GamePhase, countdownTicksRemaining: number): string {
    if (phase !== 'countdown') return '';
    if (countdownTicksRemaining <= 0) return 'GO!';
    const seconds = Math.ceil(countdownTicksRemaining / SPACE_WAR_CONSTANTS.TICK_RATE_HZ);
    return String(seconds);
}

export function formatMatchTimeRemaining(ticksRemaining: number): string {
    const totalSec = Math.ceil(ticksRemaining / SPACE_WAR_CONSTANTS.TICK_RATE_HZ);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${sec.toString().padStart(2, '0')}`;
}

export function formatRespawnCountdown(ticksRemaining: number): string {
    const sec = Math.ceil(ticksRemaining / SPACE_WAR_CONSTANTS.TICK_RATE_HZ);
    return `${sec}s`;
}

/** Progress from 0–100 while waiting to respawn (100 means ready to spawn). */
export function respawnProgressPercent(ticksRemaining: number, respawnDelaySec: number): number {
    const totalTicks = Math.max(1, respawnDelaySec * SPACE_WAR_CONSTANTS.TICK_RATE_HZ);
    const elapsed = totalTicks - ticksRemaining;
    return Math.min(100, Math.max(0, (elapsed / totalTicks) * 100));
}

export function didPhaseJustFinish(prevPhase: GamePhase, newPhase: GamePhase): boolean {
    return newPhase === 'finished' && prevPhase !== 'finished';
}

export function isStaleStateUpdate(latestTick: number, newTick: number): boolean {
    return newTick < latestTick;
}

export interface StateUpdateEffects {
    playPhaserSound: boolean;
    playPhotonSound: boolean;
    playExplosionSound: boolean;
    playHitSound: boolean;
    playHyperspaceSound: boolean;
    playWarningSound: boolean;
    justFinished: boolean;
}

export function computeStateUpdateEffects(
    prevState: SpaceWarState,
    newState: SpaceWarState,
    localSlotIndex: number | null
): StateUpdateEffects {
    const playPhaserSound =
        newState.tick > prevState.tick && countPendingFires(prevState, newState, 'firePhaserPending') > 0;
    const playPhotonSound =
        newState.tick > prevState.tick && countPendingFires(prevState, newState, 'firePhotonPending') > 0;

    let playExplosionSound = false;
    if (newState.explosions.length > prevState.explosions.length) {
        playExplosionSound = true;
    }

    let playHitSound = false;
    for (const player of newState.players) {
        const prev = prevState.ships[player.slotIndex];
        const next = newState.ships[player.slotIndex];
        if (prev && next && next.shieldEnergy < prev.shieldEnergy && next.alive) {
            playHitSound = true;
        }
    }

    let playHyperspaceSound = false;
    for (const ship of Object.values(newState.ships)) {
        const prev = prevState.ships[ship.slotIndex];
        if (prev && prev.hyperspacePhase !== ship.hyperspacePhase && ship.hyperspacePhase !== null) {
            playHyperspaceSound = true;
        }
    }

    let playWarningSound = false;
    if (localSlotIndex !== null) {
        const ship = newState.ships[localSlotIndex];
        if (ship) {
            playWarningSound =
                ship.weaponEnergy < SPACE_WAR_CONSTANTS.LOW_ENERGY_WARNING_THRESHOLD ||
                ship.shieldEnergy < SPACE_WAR_CONSTANTS.LOW_SHIELD_WARNING_THRESHOLD;
        }
    }

    return {
        playPhaserSound,
        playPhotonSound,
        playExplosionSound,
        playHitSound,
        playHyperspaceSound,
        playWarningSound,
        justFinished: didPhaseJustFinish(prevState.phase, newState.phase)
    };
}

function countPendingFires(
    prev: SpaceWarState,
    next: SpaceWarState,
    key: 'firePhaserPending' | 'firePhotonPending'
): number {
    let count = 0;
    for (const slot of Object.keys(next.ships)) {
        const n = next.ships[Number(slot)]!;
        const p = prev.ships[Number(slot)];
        if (p && p[key] && !n[key]) count++;
    }
    return count;
}

export interface ConnectRoomResult {
    roomError: string | null;
}

export async function connectSpaceWarRoom(options: {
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
                'Not connected to room worker (localhost:8792). Run npm run dev from packages/space-war and confirm the ROOM process is up.'
        };
    }

    return { roomError: null };
}

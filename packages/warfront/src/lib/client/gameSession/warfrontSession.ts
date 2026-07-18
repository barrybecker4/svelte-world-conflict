import { WARFRONT_CONSTANTS, type GamePhase } from '$lib/game/constants/gameConstants';
import type { WarfrontState } from '$lib/game/entities/gameTypes';

export function isPlayerSpectating(localSlotIndex: number | null, state: WarfrontState): boolean {
    if (localSlotIndex === null) return false;
    const player = state.players.find(p => p.slotIndex === localSlotIndex);
    return player !== undefined && player.eliminated;
}

export function formatCountdownText(phase: GamePhase, countdownTicksRemaining: number): string {
    if (phase !== 'countdown') return '';
    if (countdownTicksRemaining <= 0) return 'GO!';
    const seconds = Math.ceil(countdownTicksRemaining / WARFRONT_CONSTANTS.TICK_RATE_HZ);
    return String(seconds);
}

export interface StateUpdateEffects {
    playFireSound: boolean;
    playArtillerySound: boolean;
    playExplosionSound: boolean;
    playBuildCompleteSound: boolean;
    playUnitReadySound: boolean;
    playResearchCompleteSound: boolean;
    playWarningSound: boolean;
    justFinished: boolean;
    justEliminated: boolean;
}

export function computeStateUpdateEffects(
    prev: WarfrontState,
    next: WarfrontState,
    localSlotIndex: number | null
): StateUpdateEffects {
    const newExplosion = next.explosions.some(e => !prev.explosions.some(p => p.id === e.id));
    const newTracer = next.tracers.length > 0 && next.tick > prev.tick && next.tracers.some(t => t.ticksRemaining >= 1);
    const newProjectile = next.projectiles.some(p => p.ticksElapsed === 0) && next.tick > prev.tick;

    let playBuildCompleteSound = false;
    let playUnitReadySound = false;
    let playWarningSound = false;
    if (localSlotIndex !== null) {
        for (const id of Object.keys(next.structures)) {
            const s = next.structures[id]!;
            const before = prev.structures[id];
            if (s.owner !== localSlotIndex || !before) continue;
            if (before.buildProgress < 1 && s.buildProgress >= 1) playBuildCompleteSound = true;
            if (s.hp < before.hp) playWarningSound = s.type === 'hq';
        }
        const prevPlayer = prev.players.find(p => p.slotIndex === localSlotIndex);
        const nextPlayer = next.players.find(p => p.slotIndex === localSlotIndex);
        if (prevPlayer && nextPlayer && nextPlayer.unitsBuilt > prevPlayer.unitsBuilt) {
            playUnitReadySound = true;
        }
    }

    let playResearchCompleteSound = false;
    if (localSlotIndex !== null) {
        const prevResearch = prev.research[localSlotIndex];
        const nextResearch = next.research[localSlotIndex];
        if (prevResearch && nextResearch && nextResearch.unlocked.length > prevResearch.unlocked.length) {
            playResearchCompleteSound = true;
        }
    }

    const prevMe = localSlotIndex !== null ? prev.players.find(p => p.slotIndex === localSlotIndex) : undefined;
    const nextMe = localSlotIndex !== null ? next.players.find(p => p.slotIndex === localSlotIndex) : undefined;

    return {
        playFireSound: newTracer,
        playArtillerySound: newProjectile,
        playExplosionSound: newExplosion,
        playBuildCompleteSound,
        playUnitReadySound,
        playResearchCompleteSound,
        playWarningSound,
        justFinished: next.phase === 'finished' && prev.phase !== 'finished',
        justEliminated: !!nextMe?.eliminated && !prevMe?.eliminated
    };
}

export interface ConnectRoomResult {
    roomError: string | null;
}

export async function connectWarfrontRoom(options: {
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
                'Not connected to room worker. Run npm run dev -w warfront from the repo root and confirm the ROOM process is up.'
        };
    }

    return { roomError: null };
}

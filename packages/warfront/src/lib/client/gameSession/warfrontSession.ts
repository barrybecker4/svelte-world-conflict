import { WARFRONT_CONSTANTS, type GamePhase } from '$lib/game/constants/gameConstants';
import type { ResearchProjectId } from '$lib/game/constants/researchProjects';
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
    /** Largest new explosion this update, if any. */
    explosionSize: 'small' | 'medium' | 'large' | null;
    playPlaceSound: boolean;
    playBuildCompleteSound: boolean;
    playUnitReadySound: boolean;
    playQueueSound: boolean;
    playResearchStartSound: boolean;
    playResearchCompleteSound: boolean;
    /** Projects that newly unlocked for the local player this update. */
    newlyUnlockedResearch: ResearchProjectId[];
    playWarningSound: boolean;
    /** Local engineers are on-site actively building or assisting. */
    buildHumActive: boolean;
    justFinished: boolean;
    justEliminated: boolean;
}

/** True when a local engineer is stopped at a build/assist target (mirrors economy build-power). */
export function isLocalBuildHumActive(state: WarfrontState, localSlotIndex: number): boolean {
    for (const id of Object.keys(state.units)) {
        const unit = state.units[id]!;
        if (unit.owner !== localSlotIndex) continue;
        const order = unit.orders[0];
        if (!order || (order.kind !== 'build' && order.kind !== 'assist') || !order.targetId) continue;
        if (unit.path !== null) continue;
        if (!state.structures[order.targetId]) continue;
        return true;
    }
    return false;
}

export function computeStateUpdateEffects(
    prev: WarfrontState,
    next: WarfrontState,
    localSlotIndex: number | null
): StateUpdateEffects {
    let explosionSize: 'small' | 'medium' | 'large' | null = null;
    for (const e of next.explosions) {
        if (prev.explosions.some(p => p.id === e.id)) continue;
        if (!explosionSize || sizeRank(e.size) > sizeRank(explosionSize)) {
            explosionSize = e.size;
        }
    }
    const newTracer = next.tracers.length > 0 && next.tick > prev.tick && next.tracers.some(t => t.ticksRemaining >= 1);
    const newProjectile = next.projectiles.some(p => p.ticksElapsed === 0) && next.tick > prev.tick;

    let playPlaceSound = false;
    let playBuildCompleteSound = false;
    let playUnitReadySound = false;
    let playQueueSound = false;
    let playResearchStartSound = false;
    let playWarningSound = false;
    let buildHumActive = false;

    if (localSlotIndex !== null) {
        buildHumActive = isLocalBuildHumActive(next, localSlotIndex);

        for (const id of Object.keys(next.structures)) {
            const s = next.structures[id]!;
            if (s.owner !== localSlotIndex) continue;
            const before = prev.structures[id];
            if (!before) {
                if (s.buildProgress < 1) playPlaceSound = true;
                continue;
            }
            if (before.buildProgress < 1 && s.buildProgress >= 1) playBuildCompleteSound = true;
            if (s.hp < before.hp) playWarningSound = s.type === 'hq';
            if (s.buildQueue.length > before.buildQueue.length) playQueueSound = true;
            if (s.researchProjectId && s.researchProjectId !== before.researchProjectId) {
                playResearchStartSound = true;
            }
        }

        const prevPlayer = prev.players.find(p => p.slotIndex === localSlotIndex);
        const nextPlayer = next.players.find(p => p.slotIndex === localSlotIndex);
        if (prevPlayer && nextPlayer && nextPlayer.unitsBuilt > prevPlayer.unitsBuilt) {
            playUnitReadySound = true;
        }
    }

    let playResearchCompleteSound = false;
    const newlyUnlockedResearch: ResearchProjectId[] = [];
    if (localSlotIndex !== null) {
        const prevResearch = prev.research[localSlotIndex];
        const nextResearch = next.research[localSlotIndex];
        if (prevResearch && nextResearch && nextResearch.unlocked.length > prevResearch.unlocked.length) {
            playResearchCompleteSound = true;
            const prevSet = new Set(prevResearch.unlocked);
            for (const id of nextResearch.unlocked) {
                if (!prevSet.has(id)) newlyUnlockedResearch.push(id);
            }
        }
    }

    const prevMe = localSlotIndex !== null ? prev.players.find(p => p.slotIndex === localSlotIndex) : undefined;
    const nextMe = localSlotIndex !== null ? next.players.find(p => p.slotIndex === localSlotIndex) : undefined;

    return {
        playFireSound: newTracer,
        playArtillerySound: newProjectile,
        playExplosionSound: explosionSize !== null,
        explosionSize,
        playPlaceSound,
        playBuildCompleteSound,
        playUnitReadySound,
        playQueueSound,
        playResearchStartSound,
        playResearchCompleteSound,
        newlyUnlockedResearch,
        playWarningSound,
        buildHumActive,
        justFinished: next.phase === 'finished' && prev.phase !== 'finished',
        justEliminated: !!nextMe?.eliminated && !prevMe?.eliminated
    };
}

function sizeRank(size: 'small' | 'medium' | 'large'): number {
    return size === 'large' ? 3 : size === 'medium' ? 2 : 1;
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

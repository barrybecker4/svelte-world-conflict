import type { ResearchProjectId } from '$lib/game/constants/researchProjects';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import { isBuilderOnSite } from '$lib/game/simulation/units/buildSite';

export interface StateUpdateEffects {
    playFireSound: boolean;
    playLightningSound: boolean;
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
        const target = state.structures[order.targetId] ?? state.units[order.targetId];
        if (!target || !isBuilderOnSite(unit, target)) continue;
        return true;
    }
    return false;
}

function sizeRank(size: 'small' | 'medium' | 'large'): number {
    return size === 'large' ? 3 : size === 'medium' ? 2 : 1;
}

function detectCombatFx(
    prev: WarfrontState,
    next: WarfrontState
): Pick<
    StateUpdateEffects,
    'playFireSound' | 'playLightningSound' | 'playArtillerySound' | 'playExplosionSound' | 'explosionSize'
> {
    let explosionSize: 'small' | 'medium' | 'large' | null = null;
    for (const e of next.explosions) {
        if (prev.explosions.some(p => p.id === e.id)) continue;
        if (!explosionSize || sizeRank(e.size) > sizeRank(explosionSize)) {
            explosionSize = e.size;
        }
    }
    const tickAdvanced = next.tick > prev.tick;
    const prevTracerIds = new Set(prev.tracers.map(t => t.id));
    const spawnedTracers = tickAdvanced
        ? next.tracers.filter(t => !prevTracerIds.has(t.id))
        : [];
    const newLightning = spawnedTracers.some(t => t.style === 'lightning');
    const newFire = spawnedTracers.some(t => t.style !== 'lightning');
    const newProjectile = next.projectiles.some(p => p.ticksElapsed === 0) && tickAdvanced;
    return {
        playFireSound: newFire,
        playLightningSound: newLightning,
        playArtillerySound: newProjectile,
        playExplosionSound: explosionSize !== null,
        explosionSize
    };
}

function detectConstructionFx(
    prev: WarfrontState,
    next: WarfrontState,
    localSlotIndex: number
): Pick<
    StateUpdateEffects,
    'playPlaceSound' | 'playBuildCompleteSound' | 'playUnitReadySound' | 'playQueueSound' | 'playWarningSound' | 'buildHumActive'
> {
    let playPlaceSound = false;
    let playBuildCompleteSound = false;
    let playUnitReadySound = false;
    let playQueueSound = false;
    let playWarningSound = false;
    const buildHumActive = isLocalBuildHumActive(next, localSlotIndex);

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
    }

    const prevPlayer = prev.players.find(p => p.slotIndex === localSlotIndex);
    const nextPlayer = next.players.find(p => p.slotIndex === localSlotIndex);
    if (prevPlayer && nextPlayer && nextPlayer.unitsBuilt > prevPlayer.unitsBuilt) {
        playUnitReadySound = true;
    }

    return {
        playPlaceSound,
        playBuildCompleteSound,
        playUnitReadySound,
        playQueueSound,
        playWarningSound,
        buildHumActive
    };
}

function detectResearchFx(
    prev: WarfrontState,
    next: WarfrontState,
    localSlotIndex: number
): Pick<StateUpdateEffects, 'playResearchStartSound' | 'playResearchCompleteSound' | 'newlyUnlockedResearch'> {
    let playResearchStartSound = false;
    const prevResearch = prev.research[localSlotIndex];
    const nextResearch = next.research[localSlotIndex];
    if (prevResearch && nextResearch) {
        const prevActive = new Set(prevResearch.active);
        for (const id of nextResearch.active) {
            if (!prevActive.has(id)) {
                playResearchStartSound = true;
                break;
            }
        }
    }

    let playResearchCompleteSound = false;
    const newlyUnlockedResearch: ResearchProjectId[] = [];
    if (prevResearch && nextResearch && nextResearch.unlocked.length > prevResearch.unlocked.length) {
        playResearchCompleteSound = true;
        const prevSet = new Set(prevResearch.unlocked);
        for (const id of nextResearch.unlocked) {
            if (!prevSet.has(id)) newlyUnlockedResearch.push(id);
        }
    }

    return { playResearchStartSound, playResearchCompleteSound, newlyUnlockedResearch };
}

function detectOutcomeFx(
    prev: WarfrontState,
    next: WarfrontState,
    localSlotIndex: number | null
): Pick<StateUpdateEffects, 'justFinished' | 'justEliminated'> {
    const prevMe = localSlotIndex !== null ? prev.players.find(p => p.slotIndex === localSlotIndex) : undefined;
    const nextMe = localSlotIndex !== null ? next.players.find(p => p.slotIndex === localSlotIndex) : undefined;
    return {
        justFinished: next.phase === 'finished' && prev.phase !== 'finished',
        justEliminated: !!nextMe?.eliminated && !prevMe?.eliminated
    };
}

export function computeStateUpdateEffects(
    prev: WarfrontState,
    next: WarfrontState,
    localSlotIndex: number | null
): StateUpdateEffects {
    const combat = detectCombatFx(prev, next);
    const outcome = detectOutcomeFx(prev, next, localSlotIndex);

    if (localSlotIndex === null) {
        return {
            ...combat,
            playPlaceSound: false,
            playBuildCompleteSound: false,
            playUnitReadySound: false,
            playQueueSound: false,
            playResearchStartSound: false,
            playResearchCompleteSound: false,
            newlyUnlockedResearch: [],
            playWarningSound: false,
            buildHumActive: false,
            ...outcome
        };
    }

    const construction = detectConstructionFx(prev, next, localSlotIndex);
    const research = detectResearchFx(prev, next, localSlotIndex);
    return {
        ...combat,
        ...construction,
        ...research,
        ...outcome
    };
}

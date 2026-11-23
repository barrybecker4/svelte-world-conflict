import type { ResearchProjectId } from '#lib/game/constants/researchProjects.js';
import type { StructureTypeId } from '#lib/game/constants/structureTypes.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { hasActiveBuildWork } from '#lib/game/simulation/construction/constructionWork.js';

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
    /** A local non-HQ structure lost HP or was destroyed this update (first one found). */
    structureDamage: StructureDamage | null;
    /** Local engineers are on-site actively building or assisting. */
    buildHumActive: boolean;
    justFinished: boolean;
    justEliminated: boolean;
}

export interface StructureDamage {
    type: StructureTypeId;
    x: number;
    y: number;
    destroyed: boolean;
}

/** True when a local engineer is stopped at a build/assist target (mirrors economy build-power). */
export function isLocalBuildHumActive(state: WarfrontState, localSlotIndex: number): boolean {
    return hasActiveBuildWork(state, localSlotIndex);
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
    const spawnedTracers = tickAdvanced ? next.tracers.filter(t => !prevTracerIds.has(t.id)) : [];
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
    | 'playPlaceSound'
    | 'playBuildCompleteSound'
    | 'playUnitReadySound'
    | 'playQueueSound'
    | 'playWarningSound'
    | 'structureDamage'
    | 'buildHumActive'
> {
    let playPlaceSound = false;
    let playBuildCompleteSound = false;
    let playUnitReadySound = false;
    let playQueueSound = false;
    let playWarningSound = false;
    let structureDamage: StructureDamage | null = null;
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
        if (s.hp < before.hp) {
            if (s.type === 'hq') playWarningSound = true;
            else structureDamage ??= { type: s.type, x: s.x, y: s.y, destroyed: false };
        }
        if (s.buildQueue.length > before.buildQueue.length) playQueueSound = true;
    }

    for (const id of Object.keys(prev.structures)) {
        const before = prev.structures[id]!;
        if (before.owner !== localSlotIndex || before.type === 'hq' || next.structures[id]) continue;
        structureDamage = { type: before.type, x: before.x, y: before.y, destroyed: true };
        break;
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
        structureDamage,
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
            structureDamage: null,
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

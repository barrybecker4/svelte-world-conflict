import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { researchCompleteToast } from '#lib/game/constants/researchEligibility.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { SOUNDS, type SoundType } from '#lib/client/audio/sounds.js';
import { computeStateUpdateEffects, type StructureDamage } from '#lib/client/gameSession/stateUpdateEffects.js';
import { localPlayerWon, ordinal } from '#lib/game/ui/battleResults.js';

export const FIRE_SOUND_THROTTLE_MS = 180;
/** One HQ-under-attack alert per this window, not on every hit. */
export const HQ_ALERT_COOLDOWN_MS = 12_000;
const HQ_ALERT_TOAST_MS = 6_000;
/** One outlying-structure alert per this window, so a sustained raid does not spam. */
export const STRUCTURE_ALERT_COOLDOWN_MS = 15_000;
const STRUCTURE_ALERT_TOAST_MS = 6_000;

export interface AlertLocation {
    x: number;
    y: number;
}

export interface MatchEffectSinks {
    playSound: (sound: SoundType) => void;
    setBuildHum: (active: boolean) => void;
    toast: (opts: {
        title?: string;
        message: string;
        variant: 'success' | 'warning';
        duration: number;
        compact: boolean;
    }) => void;
    now: () => number;
    /** True when the world point is already on screen (no alert needed). */
    isInView?: (x: number, y: number) => boolean;
}

export interface MatchEffectOutcome {
    clearGhosts: boolean;
    /** Show the result overlay immediately (mid-match join to a finished game). */
    showResultOverlayImmediate: boolean;
    /** Schedule delayed victory/defeat overlay. */
    scheduleResultOverlay: { won: boolean } | null;
    /** Local player was just eliminated mid-match (HQ destroyed, not full finish). */
    justEliminated: boolean;
    /** Local HQ lost HP and the 12s alert window was open. */
    hqUnderAttack: boolean;
    /** Location of a raided non-HQ structure when its alert window was open. */
    structureUnderAttack: AlertLocation | null;
}

/**
 * Apply audio/toast side effects for an authoritative state update.
 * Returns UI outcomes the Arena shell must handle (ghosts, result overlay).
 */
export function applyMatchUpdateEffects(
    prev: WarfrontState | null,
    next: WarfrontState,
    localSlotIndex: number | null,
    sinks: MatchEffectSinks,
    fireThrottle: { lastAt: number },
    hqAlert: { lastAt: number } = { lastAt: 0 },
    structureAlert: { lastAt: number } = { lastAt: 0 }
): MatchEffectOutcome {
    if (!prev) {
        if (next.phase === 'finished') {
            return {
                clearGhosts: true,
                showResultOverlayImmediate: true,
                scheduleResultOverlay: null,
                justEliminated: false,
                hqUnderAttack: false,
                structureUnderAttack: null
            };
        }
        return {
            clearGhosts: false,
            showResultOverlayImmediate: false,
            scheduleResultOverlay: null,
            justEliminated: false,
            hqUnderAttack: false,
            structureUnderAttack: null
        };
    }

    const effects = computeStateUpdateEffects(prev, next, localSlotIndex);
    const now = sinks.now();

    if (now - fireThrottle.lastAt > FIRE_SOUND_THROTTLE_MS) {
        if (effects.playLightningSound) {
            sinks.playSound(SOUNDS.LIGHTNING);
            fireThrottle.lastAt = now;
        } else if (effects.playFireSound) {
            sinks.playSound(SOUNDS.FIRE);
            fireThrottle.lastAt = now;
        }
    }
    if (effects.playArtillerySound) sinks.playSound(SOUNDS.ARTILLERY);
    if (effects.playExplosionSound) {
        sinks.playSound(effects.explosionSize === 'large' ? SOUNDS.EXPLOSION_LARGE : SOUNDS.EXPLOSION);
    }
    if (effects.playPlaceSound) sinks.playSound(SOUNDS.PLACE);
    if (effects.playBuildCompleteSound) sinks.playSound(SOUNDS.BUILD_COMPLETE);
    if (effects.playUnitReadySound) sinks.playSound(SOUNDS.UNIT_READY);
    if (effects.playQueueSound) sinks.playSound(SOUNDS.QUEUE);
    if (effects.playResearchStartSound) sinks.playSound(SOUNDS.RESEARCH_START);
    if (effects.playResearchCompleteSound) sinks.playSound(SOUNDS.RESEARCH_COMPLETE);
    for (const projectId of effects.newlyUnlockedResearch) {
        const copy = researchCompleteToast(projectId);
        sinks.toast({
            title: copy.title,
            message: copy.message,
            variant: 'success',
            duration: 5000,
            compact: true
        });
    }
    const hqUnderAttack =
        effects.playWarningSound && (hqAlert.lastAt === 0 || now - hqAlert.lastAt >= HQ_ALERT_COOLDOWN_MS);
    if (hqUnderAttack) {
        hqAlert.lastAt = now;
        sinks.playSound(SOUNDS.WARNING);
        sinks.toast({
            message: 'HQ under attack. Press F to jump home.',
            variant: 'warning',
            duration: HQ_ALERT_TOAST_MS,
            compact: true
        });
    }
    const structureUnderAttack = hqUnderAttack
        ? null
        : alertStructureDamage(effects.structureDamage, now, sinks, structureAlert);
    sinks.setBuildHum(effects.buildHumActive && next.phase === 'playing');

    if (effects.justEliminated && !effects.justFinished) {
        sinks.playSound(SOUNDS.WARNING);
        const place =
            next.gameplaySettings.matchMode === 'ffa'
                ? next.players.find(p => p.slotIndex === localSlotIndex)?.finishPlace
                : undefined;
        sinks.toast({
            message:
                place === undefined
                    ? 'Your HQ has fallen — you are eliminated'
                    : `Your HQ has fallen — ${ordinal(place)} place`,
            variant: 'warning',
            duration: 5000,
            compact: true
        });
    }

    if (effects.justFinished) {
        sinks.setBuildHum(false);
        const won = localPlayerWon(next, localSlotIndex);
        if (!effects.playExplosionSound) {
            sinks.playSound(SOUNDS.EXPLOSION_LARGE);
        }
        return {
            clearGhosts: true,
            showResultOverlayImmediate: false,
            scheduleResultOverlay: { won },
            justEliminated: effects.justEliminated,
            hqUnderAttack,
            structureUnderAttack
        };
    }

    return {
        clearGhosts: false,
        showResultOverlayImmediate: false,
        scheduleResultOverlay: null,
        justEliminated: effects.justEliminated,
        hqUnderAttack,
        structureUnderAttack
    };
}

function alertStructureDamage(
    damage: StructureDamage | null,
    now: number,
    sinks: MatchEffectSinks,
    structureAlert: { lastAt: number }
): AlertLocation | null {
    if (!damage) return null;
    if (structureAlert.lastAt !== 0 && now - structureAlert.lastAt < STRUCTURE_ALERT_COOLDOWN_MS) return null;
    if (sinks.isInView?.(damage.x, damage.y)) return null;
    structureAlert.lastAt = now;
    sinks.playSound(SOUNDS.WARNING);
    const name = STRUCTURE_TYPES[damage.type].name;
    sinks.toast({
        message: `${name} ${damage.destroyed ? 'destroyed' : 'under attack'}. Press G to jump there.`,
        variant: 'warning',
        duration: STRUCTURE_ALERT_TOAST_MS,
        compact: true
    });
    return { x: damage.x, y: damage.y };
}

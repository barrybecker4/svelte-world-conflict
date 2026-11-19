/**
 * Client presentation UI — floating texts from wire presentation (not cleared recent* state).
 */

import { writable, type Writable } from 'svelte/store';
import type {
    ConquestEvent,
    PlayerEliminationEvent,
    ReinforcementEvent
} from '#lib/game/entities/gameTypes.js';
import type { AdvanceSimulationPresentation } from '#lib/game/actions/types.js';

export interface FloatingTextItem {
    id: string;
    planetId: number;
    text: string;
    color: string;
    /** Vertical offset in CSS pixels (e.g. elimination above planet) */
    offsetY?: number;
    /** Delay before showing (ms), e.g. elimination after conquest toast */
    delayMs?: number;
}

export interface PendingPresentationUi {
    reinforcements: ReinforcementEvent[];
    conquests: ConquestEvent[];
    eliminations: PlayerEliminationEvent[];
}

export interface BattleUnmaskRecord {
    planetId: number;
    winnerShipsRemaining: number;
    winnerColor: string;
}

export function createEmptyPendingPresentationUi(): PendingPresentationUi {
    return { reinforcements: [], conquests: [], eliminations: [] };
}

function appendUniqueById<T extends { id: string }>(existing: T[], incoming: T[] | undefined): T[] {
    if (!incoming?.length) return existing;
    const seen = new Set(existing.map(e => e.id));
    const next = [...existing];
    for (const event of incoming) {
        if (!seen.has(event.id)) {
            seen.add(event.id);
            next.push(event);
        }
    }
    return next;
}

/** Merge wire presentation events into a pending queue (deduped by id). */
export function appendPresentationEvents(
    pending: PendingPresentationUi,
    presentation?: AdvanceSimulationPresentation
): PendingPresentationUi {
    if (!presentation) return pending;
    return {
        reinforcements: appendUniqueById(pending.reinforcements, presentation.reinforcementEvents),
        conquests: appendUniqueById(pending.conquests, presentation.conquestEvents),
        eliminations: appendUniqueById(pending.eliminations, presentation.eliminationEvents)
    };
}

function reinforcementText(event: ReinforcementEvent): FloatingTextItem {
    return {
        id: event.id,
        planetId: event.planetId,
        text: `+${event.ships} Reinforcements`,
        color: event.playerColor
    };
}

function conquestText(event: ConquestEvent): FloatingTextItem {
    return {
        id: event.id,
        planetId: event.planetId,
        text: 'Conquered!',
        color: event.attackerColor
    };
}

function eliminationText(event: PlayerEliminationEvent, delayMs = 0): FloatingTextItem {
    return {
        id: event.id,
        planetId: event.planetId,
        text: `${event.playerName} has been eliminated!`,
        color: event.playerColor,
        offsetY: -30,
        delayMs: delayMs > 0 ? delayMs : undefined
    };
}

/**
 * Release floating texts for planets with no active battle animation.
 * Eliminations tied to a conquest at the same planet are delayed after the conquest toast.
 */
export function drainReadyPresentationTexts(
    pending: PendingPresentationUi,
    activeBattlePlanetIds: Set<number>
): { texts: FloatingTextItem[]; pending: PendingPresentationUi } {
    const texts: FloatingTextItem[] = [];
    const remaining: PendingPresentationUi = createEmptyPendingPresentationUi();

    for (const event of pending.reinforcements) {
        if (activeBattlePlanetIds.has(event.planetId)) {
            remaining.reinforcements.push(event);
        } else {
            texts.push(reinforcementText(event));
        }
    }

    const conquestPlanetIds = new Set<number>();
    for (const event of pending.conquests) {
        if (activeBattlePlanetIds.has(event.planetId)) {
            remaining.conquests.push(event);
        } else {
            conquestPlanetIds.add(event.planetId);
            texts.push(conquestText(event));
        }
    }

    for (const event of pending.eliminations) {
        if (activeBattlePlanetIds.has(event.planetId)) {
            remaining.eliminations.push(event);
            continue;
        }
        if (conquestPlanetIds.has(event.planetId) || pending.conquests.some(c => c.planetId === event.planetId)) {
            // Shown with conquest (or still waiting on deferred conquest)
            if (conquestPlanetIds.has(event.planetId)) {
                texts.push(eliminationText(event, 1500));
            } else {
                remaining.eliminations.push(event);
            }
            continue;
        }
        texts.push(eliminationText(event));
    }

    return { texts, pending: remaining };
}

/**
 * When a battle overlay closes: flush deferred texts for that planet and explain
 * any remaining ship count delta (same-tick AI builds).
 */
export function drainBattleUnmaskTexts(
    pending: PendingPresentationUi,
    unmask: BattleUnmaskRecord,
    liveShips: number
): { texts: FloatingTextItem[]; pending: PendingPresentationUi } {
    const deferredReinforcementShips = pending.reinforcements
        .filter(e => e.planetId === unmask.planetId)
        .reduce((sum, e) => sum + e.ships, 0);

    const texts: FloatingTextItem[] = [];
    const remaining: PendingPresentationUi = createEmptyPendingPresentationUi();

    for (const event of pending.reinforcements) {
        if (event.planetId === unmask.planetId) {
            texts.push(reinforcementText(event));
        } else {
            remaining.reinforcements.push(event);
        }
    }

    let releasedConquest = false;
    for (const event of pending.conquests) {
        if (event.planetId === unmask.planetId) {
            texts.push(conquestText(event));
            releasedConquest = true;
        } else {
            remaining.conquests.push(event);
        }
    }

    for (const event of pending.eliminations) {
        if (event.planetId === unmask.planetId) {
            texts.push(eliminationText(event, releasedConquest ? 1500 : 0));
        } else {
            remaining.eliminations.push(event);
        }
    }

    const aiDelta = liveShips - unmask.winnerShipsRemaining - deferredReinforcementShips;
    if (aiDelta > 0) {
        texts.push({
            id: `ship-delta-${unmask.planetId}-${unmask.winnerShipsRemaining}-${liveShips}`,
            planetId: unmask.planetId,
            text: `+${aiDelta}`,
            color: unmask.winnerColor
        });
    }

    return { texts, pending: remaining };
}

// --- Store wiring ---

export const pendingPresentationUi: Writable<PendingPresentationUi> = writable(
    createEmptyPendingPresentationUi()
);

/** Unmask notifications from battleAnimationStore (consumed by FloatingTextManager). */
export const battleUnmaskEvents: Writable<BattleUnmaskRecord[]> = writable([]);

export function ingestPresentationUi(presentation?: AdvanceSimulationPresentation): void {
    if (!presentation) return;
    pendingPresentationUi.update(pending => appendPresentationEvents(pending, presentation));
}

export function notifyBattleUnmask(unmask: BattleUnmaskRecord): void {
    battleUnmaskEvents.update(list => [...list, unmask]);
}

export function resetPresentationUi(): void {
    pendingPresentationUi.set(createEmptyPendingPresentationUi());
    battleUnmaskEvents.set([]);
}

/**
 * Factory functions for victory and elimination callbacks used by useGameStateEffects.
 * Keeps GalactopolyGame.svelte thin by moving callback logic here.
 */
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import type { PlayerEvent } from '$lib/client/stores/playerEventStore';
import { waitForPlayerAnimations } from '$lib/client/utils/gameStateUtils';
import { logger } from 'multiplayer-framework/shared';

export interface VictoryHandlerBag {
    setShowVictoryModal: (show: boolean) => void;
    setHasShownVictoryModal: (shown: boolean) => void;
    waitForPlayerAnimations: (slotIndex: number, maxWaitMs?: number) => Promise<void>;
}

function waitForEliminatedLandingAnimations(
    state: GalactopolyGameStateData | null,
    waitAnim: (slotIndex: number, maxWaitMs?: number) => Promise<void>
): Promise<void> {
    const eliminatedSlots = [...new Set(state?.eliminatedPlayers ?? [])];
    if (eliminatedSlots.length === 0) {
        return Promise.resolve();
    }
    return Promise.all(eliminatedSlots.map(slot => waitAnim(slot, 15000))).then(() => undefined);
}

/**
 * Returns a callback for onVictoryDetected that waits for animations then shows the victory modal.
 */
export function createVictoryHandler(bag: VictoryHandlerBag) {
    const { setShowVictoryModal, setHasShownVictoryModal, waitForPlayerAnimations: waitAnim } = bag;
    return (winner: { slotIndex: number; name: string }, state: GalactopolyGameStateData | null) => {
        setHasShownVictoryModal(true);
        waitForEliminatedLandingAnimations(state, waitAnim)
            .then(() => setShowVictoryModal(true))
            .catch(err => {
                logger.warn('[GalactopolyGame] Failed waiting for animation before showing victory:', err);
                setShowVictoryModal(true);
            });
    };
}

export interface EliminationHandlerBag {
    getPlayerEvents: () => PlayerEvent[];
    setEliminatedPlayer: (player: { slotIndex: number; name: string; token: string } | null) => void;
    setBankruptcyMessage: (message: string | null) => void;
    setShowEliminationDialog: (show: boolean) => void;
    addShownElimination: (slotIndex: number) => void;
    waitForPlayerAnimations: (slotIndex: number, maxWaitMs?: number) => Promise<void>;
}

function getBankruptcyMessage(events: PlayerEvent[], slotIndex: number): string | null {
    const bankruptcyEvent = events.find(e => e.playerSlotIndex === slotIndex && e.eventType === 'bankrupt');
    return bankruptcyEvent?.message ?? null;
}

function showEliminationDialog(bag: EliminationHandlerBag, player: { slotIndex: number; name: string; token: string }) {
    bag.setEliminatedPlayer(player);
    bag.setBankruptcyMessage(getBankruptcyMessage(bag.getPlayerEvents(), player.slotIndex));
    bag.setShowEliminationDialog(true);
}

/**
 * Returns a callback for onEliminationDetected that shows the elimination dialog,
 * optionally after waiting for movement animation.
 */
export function createEliminationHandler(bag: EliminationHandlerBag) {
    return (player: { slotIndex: number; name: string; token: string }, state: GalactopolyGameStateData | null) => {
        bag.addShownElimination(player.slotIndex);

        // Game-ending eliminations are covered by the victory modal after landing animation.
        if (state?.status === 'COMPLETED') {
            return;
        }

        bag.waitForPlayerAnimations(player.slotIndex, 15000)
            .then(() => showEliminationDialog(bag, player))
            .catch(err => {
                logger.warn('[GalactopolyGame] Failed waiting for animation before showing bankruptcy:', err);
                showEliminationDialog(bag, player);
            });
    };
}

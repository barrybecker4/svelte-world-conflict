/**
 * Composable for managing reactive game state effects
 * Note: This composable sets up effects that should be called from $effect in the component
 */
import { onDestroy } from 'svelte';
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import type { TradeOffer } from '$lib/game/entities/gameTypes';
import type { AuctionState } from '$lib/game/entities/gameTypes';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { AuctionManager } from '$lib/game/mechanics/AuctionManager';
import { GameApiClient } from '$lib/client/gameController/GameApiClient';
import { addEvent } from '$lib/client/stores/playerEventStore';

export interface UseGameStateEffectsCallbacks {
    onTradeDetected: (trade: TradeOffer) => void;
    onVictoryDetected: (winner: { slotIndex: number; name: string }) => void;
    onAuctionDetected: (auction: AuctionState | null) => void;
    onGameStateUpdate: (gameState: GalactopolyGameStateData) => void;
}

export interface UseGameStateEffectsReturn {
    setupTradeEffect: (
        getGameState: () => GalactopolyGameStateData | null,
        playerSlotIndex: number,
        isTradeModalOpen: () => boolean
    ) => () => void;
    setupVictoryEffect: (
        getGameState: () => GalactopolyGameStateData | null,
        playerSlotIndex: number,
        hasShownVictoryModal: () => boolean
    ) => () => void;
    setupAuctionEffect: (
        getGameState: () => GalactopolyGameStateData | null,
        onEndAuction: () => Promise<void>
    ) => () => void;
}

/**
 * Composable for managing reactive game state effects
 */
export function useGameStateEffects(
    getGameId: () => string,
    callbacks: UseGameStateEffectsCallbacks
): UseGameStateEffectsReturn {
    let auctionCheckInterval: ReturnType<typeof setInterval> | null = null;

    const setupTradeEffect = (
        getGameState: () => GalactopolyGameStateData | null,
        playerSlotIndex: number,
        isTradeModalOpen: () => boolean
    ): (() => void) => {
        // This function will be called from $effect in the component
        return () => {
            const gameState = getGameState();
            if (!gameState) return;
            
            const state = GalactopolyGameState.fromJSON(gameState);
            const pendingTrades = state.getPlayerTrades(playerSlotIndex);
            
            console.log('[useGameStateEffects] Trade check effect running. Pending trades:', pendingTrades.length, 'Modal open:', isTradeModalOpen());
            
            // Check if there's a trade where we're the recipient
            const incomingTrade = pendingTrades.find(t => t.recipientSlot === playerSlotIndex && t.status === 'pending');
            if (incomingTrade && !isTradeModalOpen()) {
                console.log('[useGameStateEffects] Opening modal for incoming trade');
                callbacks.onTradeDetected(incomingTrade);
            }
        };
    };

    const setupVictoryEffect = (
        getGameState: () => GalactopolyGameStateData | null,
        playerSlotIndex: number,
        hasShownVictoryModal: () => boolean
    ): (() => void) => {
        // This function will be called from $effect in the component
        return () => {
            const gameState = getGameState();
            if (!gameState) return;
            
            const state = GalactopolyGameState.fromJSON(gameState);
            const isGameComplete = state.isGameComplete();
            const winner = state.endResult;
            
            // Show victory modal if game is complete, winner is a player (not DRAWN_GAME), 
            // winner matches current player, and we haven't shown it yet
            if (isGameComplete && 
                winner && 
                winner !== 'DRAWN_GAME' && 
                typeof winner === 'object' &&
                winner.slotIndex === playerSlotIndex &&
                !hasShownVictoryModal()) {
                callbacks.onVictoryDetected(winner);
            }
        };
    };

    const setupAuctionEffect = (
        getGameState: () => GalactopolyGameStateData | null,
        onEndAuction: () => Promise<void>
    ): (() => void) => {
        // This function will be called from $effect in the component
        return () => {
            const gameState = getGameState();
            if (!gameState) {
                if (auctionCheckInterval) {
                    clearInterval(auctionCheckInterval);
                    auctionCheckInterval = null;
                }
                return;
            }

            const state = GalactopolyGameState.fromJSON(gameState);
            const activeAuction = state.state.activeAuction;
            
            // Notify about auction state change
            callbacks.onAuctionDetected(activeAuction ?? null);

            if (activeAuction) {
                // Start polling to check if auction should end
                if (!auctionCheckInterval) {
                    auctionCheckInterval = setInterval(async () => {
                        const currentGameState = getGameState();
                        if (!currentGameState) {
                            if (auctionCheckInterval) {
                                clearInterval(auctionCheckInterval);
                                auctionCheckInterval = null;
                            }
                            return;
                        }
                        const currentState = GalactopolyGameState.fromJSON(currentGameState);
                        if (!currentState.state.activeAuction) {
                            if (auctionCheckInterval) {
                                clearInterval(auctionCheckInterval);
                                auctionCheckInterval = null;
                            }
                            return;
                        }

                        // Check if auction should end
                        if (AuctionManager.checkAuctionExpired(currentState)) {
                            await onEndAuction();
                        }
                    }, 1000); // Check every second
                }
            } else {
                // No active auction, clear interval
                if (auctionCheckInterval) {
                    clearInterval(auctionCheckInterval);
                    auctionCheckInterval = null;
                }
            }
        };
    };

    onDestroy(() => {
        if (auctionCheckInterval) {
            clearInterval(auctionCheckInterval);
        }
    });

    return {
        setupTradeEffect,
        setupVictoryEffect,
        setupAuctionEffect
    };
}

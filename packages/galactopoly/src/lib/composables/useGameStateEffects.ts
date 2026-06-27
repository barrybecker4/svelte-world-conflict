/**
 * Composable for managing reactive game state effects
 * Note: This composable sets up effects that should be called from $effect in the component
 */
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import type { TradeOffer } from '$lib/game/entities/gameTypes';
import type { AuctionState } from '$lib/game/entities/gameTypes';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { logger } from 'multiplayer-framework/shared';

export interface UseGameStateEffectsCallbacks {
    onTradeDetected: (trade: TradeOffer | null) => void;
    /** gameState is passed so the receiver can delay showing the modal until movement animation completes (e.g. last opponent bankrupt from landing). */
    onVictoryDetected: (
        winner: { slotIndex: number; name: string },
        gameState: GalactopolyGameStateData | null
    ) => void;
    onAuctionDetected: (auction: AuctionState | null) => void;
    /** gameState is passed so the receiver can delay showing the dialog until movement animation completes (e.g. bankruptcy from landing). */
    onEliminationDetected: (
        eliminatedPlayer: { slotIndex: number; name: string; token: string },
        gameState: GalactopolyGameStateData | null
    ) => void;
    onGameStateUpdate: (gameState: GalactopolyGameStateData) => void;
}

export interface UseGameStateEffectsReturn {
    setupTradeEffect: (
        getGameState: () => GalactopolyGameStateData | null,
        playerSlotIndex: number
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
    setupEliminationEffect: (
        getGameState: () => GalactopolyGameStateData | null,
        shownEliminations: () => Set<number>
    ) => () => void;
}

/**
 * Composable for managing reactive game state effects
 */
export function useGameStateEffects(
    getGameId: () => string,
    callbacks: UseGameStateEffectsCallbacks
): UseGameStateEffectsReturn {
    const lastIncomingTradeKeyByPlayer = new Map<number, string>();

    const setupTradeEffect = (
        getGameState: () => GalactopolyGameStateData | null,
        playerSlotIndex: number
    ): (() => void) => {
        // This function will be called from $effect in the component
        return () => {
            const gameState = getGameState();
            if (!gameState) return;

            const state = GalactopolyGameState.fromJSON(gameState);
            const pendingTrades = state.getPlayerTrades(playerSlotIndex);

            // Check if there's a trade where we're the recipient
            const incomingTrade =
                pendingTrades.find(
                    t => Number(t.recipientSlot) === Number(playerSlotIndex) && t.status === 'pending'
                ) ?? null;

            const tradeKey = incomingTrade ? `${incomingTrade.id}:${incomingTrade.lastUpdated}` : '';
            if (tradeKey === lastIncomingTradeKeyByPlayer.get(playerSlotIndex)) {
                return;
            }
            lastIncomingTradeKeyByPlayer.set(playerSlotIndex, tradeKey);
            callbacks.onTradeDetected(incomingTrade);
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
            // and we haven't shown it yet (show for any winner, not just current player)
            if (
                isGameComplete &&
                winner &&
                winner !== 'DRAWN_GAME' &&
                typeof winner === 'object' &&
                !hasShownVictoryModal()
            ) {
                callbacks.onVictoryDetected(winner, gameState);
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
                return;
            }

            const state = GalactopolyGameState.fromJSON(gameState);
            const activeAuction = state.state.activeAuction;

            // Notify about auction state change
            // The server handles auction expiration and sends WebSocket updates
            // When the auction ends, the WebSocket will notify us and this effect will run again
            callbacks.onAuctionDetected(activeAuction ?? null);
        };
    };

    const setupEliminationEffect = (
        getGameState: () => GalactopolyGameStateData | null,
        shownEliminations: () => Set<number>
    ): (() => void) => {
        // This function will be called from $effect in the component
        return () => {
            const gameState = getGameState();
            if (!gameState) return;

            const state = GalactopolyGameState.fromJSON(gameState);
            const eliminatedPlayers = state.state.eliminatedPlayers || [];
            const shown = shownEliminations();

            // Check for newly eliminated players
            for (const eliminatedSlot of eliminatedPlayers) {
                if (!shown.has(eliminatedSlot)) {
                    const player = state.getPlayerBySlot(eliminatedSlot);
                    if (player) {
                        callbacks.onEliminationDetected(
                            {
                                slotIndex: player.slotIndex,
                                name: player.name,
                                token: player.token
                            },
                            gameState
                        );
                    }
                }
            }
        };
    };

    return {
        setupTradeEffect,
        setupVictoryEffect,
        setupAuctionEffect,
        setupEliminationEffect
    };
}

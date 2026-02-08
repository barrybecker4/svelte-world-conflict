import type { Writable } from 'svelte/store';
import { turnManager } from '$lib/game/mechanics/TurnManager';
import type { MoveSystem } from '$lib/game/mechanics/MoveSystem';
import { MoveReplayer } from '$lib/client/feedback/MoveReplayer';
import { waitForNextFrame } from '$lib/client/feedback/utils';
import { GAME_CONSTANTS } from '$lib/game/constants/gameConstants';
import { audioSystem } from '$lib/client/audio/AudioSystem';
import { SOUNDS } from '$lib/client/audio/sounds';
import type { GameStateData, Player, Region } from '$lib/game/entities/gameTypes';
import { PlayerEliminationService } from '$lib/game/mechanics/PlayerEliminationService';
import { clearBattleState, cloneGameState } from '$lib/game/utils/GameStateUtils';
import { checkGameEnd } from '$lib/game/mechanics/endGameLogic';
import { logger } from 'multiplayer-framework/shared';

/** Queue item: plain state (WebSocket) or state + stateBefore (end-turn response for correct replay). */
type QueueItem = GameStateData | { state: GameStateData; stateBefore: GameStateData };

/**
 * Manages game state updates with a single queue and a single replay path.
 *
 * - WebSocket updates are pushed and processed in order (banner + replay per update).
 * - End-turn: we freeze the queue, capture "state before", then push the response with that
 *   stateBefore so the same processNextUpdate path does one replay from our turn to final state.
 */
export class GameStateUpdater {
    private updateQueue: QueueItem[] = [];
    private isProcessingUpdate = false;
    private lastRawState: GameStateData | null = null;
    private destroyed = false;
    private onTurnReadyCallback: ((gameState: GameStateData) => void) | null = null;
    private isBattleInProgressCallback: (() => boolean) | null = null;
    private triggerAiProcessingCallback: (() => Promise<void>) | null = null;
    private lastTriggeredAiTurnKey: string | null = null;
    private static isReplayingMoves = false;
    private queueDrainedResolvers: Array<() => void> = [];
    /** When true, do not process the queue (end-turn in progress); capture state and push response with stateBefore. */
    private endTurnInProgress = false;
    /** After we replay AI moves from end-turn response, skip WebSocket updates for this turn until we see our turn again (avoids double replay when not first player). */
    private turnNumberAfterEndTurnReplay: number | null = null;

    constructor(
        private gameStateStore: Writable<GameStateData | null>,
        private regionsStore: Writable<Region[]>,
        private playersStore: Writable<Player[]>,
        private eliminationBannersStore: Writable<number[]>,
        private playerSlotIndex: number,
        private getMoveSystem: () => MoveSystem | null,
        private moveReplayer: MoveReplayer,
        private showEliminationBanner: (playerSlotIndex: number) => void
    ) {}

    /**
     * Stop processing updates and clear the queue. Call when leaving the game so the old
     * updater does not overwrite the global turnManager after the new game has loaded.
     */
    destroy(): void {
        this.destroyed = true;
        this.updateQueue = [];
        this.turnNumberAfterEndTurnReplay = null;
    }

    /**
     * Initialize with the initial game state (call after loading from server)
     */
    initializeWithState(initialState: GameStateData): void {
        this.lastRawState = clearBattleState(initialState);
    }

    /**
     * Set callback to be called when player's turn is ready for interaction
     */
    setOnTurnReadyCallback(callback: (gameState: GameStateData) => void): void {
        this.onTurnReadyCallback = callback;
    }

    /**
     * Set callback to check if a battle is currently in progress
     */
    setIsBattleInProgressCallback(callback: () => boolean): void {
        this.isBattleInProgressCallback = callback;
    }

    /**
     * Set callback to trigger AI processing when turn changes to AI player
     */
    setTriggerAiProcessingCallback(callback: () => Promise<void>): void {
        this.triggerAiProcessingCallback = callback;
    }

    /**
     * Check for player eliminations and show banners immediately
     */
    private checkForEliminations(gameState: GameStateData): void {
        const eliminatedPlayers = PlayerEliminationService.checkForEliminations(gameState);

        // Show elimination banners for each eliminated player
        for (const playerSlotIndex of eliminatedPlayers) {
            this.showEliminationBanner(playerSlotIndex);
        }
    }

    /**
     * Apply game state to all stores
     */
    private applyStateToStores(cleanState: GameStateData): void {
        this.gameStateStore.set(cleanState);
        this.regionsStore.set(cleanState.regions || []);
        this.playersStore.set(cleanState.players || []);
    }

    /**
     * Update UI state with current player slot and turn number
     */
    private updateUiState(cleanState: GameStateData): void {
        this.gameStateStore.update(state =>
            state
                ? {
                      ...state,
                      currentPlayerSlot: cleanState.currentPlayerSlot,
                      turnNumber: cleanState.turnNumber
                  }
                : state
        );
    }

    /**
     * Show "your turn" banner and wait for it to complete
     */
    private async showMyTurnBanner(cleanState: GameStateData): Promise<void> {
        turnManager.clearReplayBannerTracking();
        await turnManager.transitionToPlayer(cleanState.currentPlayerSlot, cleanState);
        this.updateUiState(cleanState);
        audioSystem.playSound(SOUNDS.GAME_STARTED);

        // Wait for banner to complete
        await new Promise<void>(resolve => {
            setTimeout(() => resolve(), GAME_CONSTANTS.BANNER_TIME + 100);
        });

        turnManager.onBannerComplete();
        turnManager.enableHighlighting();

        if (this.onTurnReadyCallback) {
            this.onTurnReadyCallback(cleanState);
        }
    }

    /**
     * Trigger AI processing if the current player is AI.
     * Only triggers once per (turnNumber, currentPlayerSlot) to avoid duplicate process-ai calls.
     */
    private triggerAiIfNeeded(cleanState: GameStateData): void {
        const currentPlayer = cleanState.players.find(p => p.slotIndex === cleanState.currentPlayerSlot);
        const isAiPlayer = currentPlayer?.isAI;

        if (!isAiPlayer || !this.triggerAiProcessingCallback) return;

        const key = `${cleanState.turnNumber ?? 0}-${cleanState.currentPlayerSlot}`;
        if (this.lastTriggeredAiTurnKey === key) return;
        this.lastTriggeredAiTurnKey = key;

        this.triggerAiProcessingCallback().catch(error => {
            logger.error('Error triggering AI processing:', error);
        });
    }

    /**
     * Find all AI players who had turns between the old state and the new state.
     * Walks the turn order from the player after oldState's current player up to
     * (but not including) newState's current player. Returns their slot indices in order.
     * When the game has ended (newState.endResult), uses oldState's turn order so we still
     * get the AI slots to replay (final state may have only the winner "active").
     */
    private findIntermediateAiSlots(
        oldState: GameStateData,
        newState: GameStateData
    ): number[] {
        const players = oldState.players || newState.players || [];
        const eliminatedSlots = new Set(
            newState.endResult ? [] : PlayerEliminationService.checkForEliminations(newState)
        );
        if (newState.endResult) {
            const activeFromOld = players
                .filter(p => !PlayerEliminationService.checkForEliminations(oldState).includes(p.slotIndex))
                .sort((a, b) => a.slotIndex - b.slotIndex);
            if (activeFromOld.length <= 1) return [];
            const oldIdx = activeFromOld.findIndex(p => p.slotIndex === oldState.currentPlayerSlot);
            if (oldIdx === -1) return [];
            const result: number[] = [];
            let i = (oldIdx + 1) % activeFromOld.length;
            const start = i;
            do {
                const slot = activeFromOld[i].slotIndex;
                if (slot !== this.playerSlotIndex) result.push(slot);
                i = (i + 1) % activeFromOld.length;
            } while (i !== start);
            return result;
        }

        const activePlayers = players
            .filter(p => !eliminatedSlots.has(p.slotIndex))
            .sort((a, b) => a.slotIndex - b.slotIndex);

        if (activePlayers.length <= 1) return [];

        const oldIdx = activePlayers.findIndex(p => p.slotIndex === oldState.currentPlayerSlot);
        const newIdx = activePlayers.findIndex(p => p.slotIndex === newState.currentPlayerSlot);
        if (oldIdx === -1 || newIdx === -1) return [];

        const result: number[] = [];
        const seen = new Set<number>();
        let i = (oldIdx + 1) % activePlayers.length;
        while (i !== newIdx) {
            const slot = activePlayers[i].slotIndex;
            if (slot !== this.playerSlotIndex) {
                if (seen.has(slot)) {
                    throw new Error(
                        `findIntermediateAiSlots: duplicate slot ${slot} in turn order (old=${oldState.currentPlayerSlot} new=${newState.currentPlayerSlot})`
                    );
                }
                seen.add(slot);
                result.push(slot);
            }
            i = (i + 1) % activePlayers.length;
        }
        return result;
    }

    /**
     * Handle other player's move with replay and optional turn transition
     * Elimination banners for players eliminated during this turn are shown after playback.
     * When replayAlreadyHandled is true, banner and replay were done by the caller (e.g. grouped per-player).
     */
    private async handleOtherPlayerMove(
        cleanState: GameStateData,
        updatedState: GameStateData,
        currentState: GameStateData,
        previousPlayerSlot: number,
        isNewTurn: boolean,
        isNowMyTurn: boolean,
        newlyEliminatedThisTurn: number[],
        replayAfterOurEndTurn: boolean,
        replayAlreadyHandled = false
    ): Promise<void> {
        if (!replayAlreadyHandled) {
            turnManager.hideBanner();
            if (!replayAfterOurEndTurn) {
                await turnManager.showReplayBannerForPlayer(previousPlayerSlot);
            }
            if (this.destroyed) return;
            GameStateUpdater.isReplayingMoves = true;
            await this.moveReplayer.replayMoves(cleanState, currentState);
            GameStateUpdater.isReplayingMoves = false;
            turnManager.setReplayingPlayerSlot(null);
        }
        if (this.destroyed) return;
        turnManager.updateGameState(cleanState);
        this.applyStateToStores(cleanState);

        // Show elimination banners at end of turn playback (not at start)
        for (const playerSlotIndex of newlyEliminatedThisTurn) {
            this.showEliminationBanner(playerSlotIndex);
        }

        if (isNewTurn && isNowMyTurn) {
            turnManager.ensureBannerWillShowFor(cleanState.currentPlayerSlot);
            await this.showMyTurnBanner(cleanState);
            if (this.destroyed) return;
        } else if (isNewTurn) {
            turnManager.hideBanner();
            turnManager.updatePlayerSlotTracking(cleanState.currentPlayerSlot);
            this.updateUiState(cleanState);
            this.triggerAiIfNeeded(cleanState);
        }
    }

    /**
     * Handle direct turn transition to local player (no other player moves to replay)
     */
    private async handleDirectTurnTransitionToMe(cleanState: GameStateData): Promise<void> {
        turnManager.ensureBannerWillShowFor(cleanState.currentPlayerSlot);
        await this.showMyTurnBanner(cleanState);
        if (this.destroyed) return;
        this.applyStateToStores(cleanState);
    }

    /**
     * Handle turn transition to another player (when local player ends turn)
     */
    private handleTurnTransitionToOtherPlayer(cleanState: GameStateData): void {
        turnManager.updateGameState(cleanState);
        turnManager.updatePlayerSlotTracking(cleanState.currentPlayerSlot);
        this.updateUiState(cleanState);
        this.applyStateToStores(cleanState);
        this.triggerAiIfNeeded(cleanState);
    }

    /**
     * Handle local player's own move (already animated by BattleManager)
     */
    private handleLocalPlayerMove(cleanState: GameStateData): void {
        turnManager.updateGameState(cleanState);
        this.applyStateToStores(cleanState);
    }

    /**
     * Return true if we should skip processing (retry later)
     */
    private shouldSkipUpdate(): boolean {
        if (this.updateQueue.length === 0) return true;
        if (!this.lastRawState) return true;
        if (this.isBattleInProgressCallback?.()) return true;
        return false;
    }

    /**
     * Return true if this update is stale (older turn than current)
     */
    private isStaleUpdate(currentState: GameStateData | null, cleanState: GameStateData): boolean {
        return !!(currentState && cleanState.turnNumber < currentState.turnNumber);
    }

    /**
     * Context for deciding how to handle an update (turn transitions, replay, eliminations)
     */
    private getUpdateContext(
        currentState: GameStateData | null,
        cleanState: GameStateData,
        updatedState: GameStateData
    ): {
        isNewTurn: boolean;
        previousPlayerSlot: number | undefined;
        isOtherPlayerMove: boolean;
        isNowMyTurn: boolean;
        willReplayTurn: boolean;
        replayAfterOurEndTurn: boolean;
        newlyEliminatedThisTurn: number[];
    } {
        const playerChanged = !!(currentState && updatedState.currentPlayerSlot !== currentState.currentPlayerSlot);
        const turnNumberIncreased = !!(currentState && updatedState.turnNumber > currentState.turnNumber);
        // Treat reconnect (no current state) as new turn so we show turn banner
        const isNewTurn = (playerChanged || turnNumberIncreased) || !currentState;
        const previousPlayerSlot = currentState?.currentPlayerSlot;
        const isOtherPlayerMove = previousPlayerSlot !== undefined && previousPlayerSlot !== this.playerSlotIndex;
        const isNowMyTurn = cleanState.currentPlayerSlot === this.playerSlotIndex;

        const hasTurnMovesToReplay = !!(cleanState.turnMoves && cleanState.turnMoves.length > 0);
        const turnMovesFromOtherPlayer =
            hasTurnMovesToReplay && previousPlayerSlot !== undefined && previousPlayerSlot !== this.playerSlotIndex;
        // Replay when we ended our turn and turn advanced (including "our turn again" after one AI - reconnect case)
        const replayAfterOurEndTurn =
            previousPlayerSlot === this.playerSlotIndex && isNewTurn;
        const willReplayTurn =
            (isOtherPlayerMove || turnMovesFromOtherPlayer || replayAfterOurEndTurn) &&
            previousPlayerSlot !== undefined;

        const eliminatedInNewState = PlayerEliminationService.checkForEliminations(cleanState);
        const eliminatedInOldState = new Set(
            currentState ? PlayerEliminationService.checkForEliminations(currentState) : []
        );
        const newlyEliminatedThisTurn = eliminatedInNewState.filter(slot => !eliminatedInOldState.has(slot));

        return {
            isNewTurn,
            previousPlayerSlot,
            isOtherPlayerMove,
            isNowMyTurn,
            willReplayTurn,
            replayAfterOurEndTurn,
            newlyEliminatedThisTurn
        };
    }

    /**
     * Apply game-end state to stores and schedule next update
     */
    private applyGameEndState(cleanState: GameStateData): void {
        if (this.destroyed) return;
        this.checkForEliminations(cleanState);
        this.gameStateStore.set(cleanState);
        this.regionsStore.set(cleanState.regions || []);
        this.playersStore.set(cleanState.players || []);
        this.lastRawState = cleanState;
        this.isProcessingUpdate = false;
        this.processNextUpdate();
    }

    /**
     * Handle WebSocket game state updates
     * Updates are queued to ensure banners complete before next update
     */
    handleGameStateUpdate(updatedState: GameStateData) {
        if (this.destroyed) return;
        this.updateQueue.push(updatedState);
        if (!this.isProcessingUpdate && !this.endTurnInProgress) {
            this.processNextUpdate();
        }
    }

    /**
     * Resolve when safe to capture state for end-turn.
     * Resolves immediately if endTurnInProgress (queue frozen) or queue already empty.
     */
    whenQueueDrained(): Promise<void> {
        if (this.endTurnInProgress || (this.updateQueue.length === 0 && !this.isProcessingUpdate)) {
            return Promise.resolve();
        }
        return new Promise(resolve => {
            this.queueDrainedResolvers.push(resolve);
        });
    }

    private resolveQueueDrained(): void {
        if (this.updateQueue.length === 0 && !this.isProcessingUpdate) {
            const resolvers = this.queueDrainedResolvers.splice(0);
            resolvers.forEach(r => r());
        }
    }

    setEndTurnInProgress(value: boolean): void {
        this.endTurnInProgress = value;
    }

    /**
     * Handle end-turn API response. Push one queue item with stateBefore so we replay
     * only AI moves (not the human's). When game ended we still queue and replay the
     * final AI turns before showing the winner; only apply immediately when there is
     * no baseline state to replay from. When stateAfterHuman is provided (state right
     * after end turn with temple soldiers), use it as stateBefore so temple soldiers
     * show immediately before AI replay.
     */
    pushEndTurnResponseAndProcess(
        newState: GameStateData,
        stateBeforeEndTurn: GameStateData | null,
        stateAfterHuman: GameStateData | null = null
    ): void {
        this.endTurnInProgress = false;
        const cleanState = clearBattleState(newState);
        const gameEndResult = checkGameEnd(cleanState, cleanState.players || []);
        if (gameEndResult.isGameEnded) {
            cleanState.endResult = gameEndResult.winner;
        }
        const baseline = stateAfterHuman ?? stateBeforeEndTurn;
        if (baseline) {
            this.updateQueue.unshift({
                state: cleanState,
                stateBefore: clearBattleState(cloneGameState(baseline))
            });
            if (!this.isProcessingUpdate) {
                this.processNextUpdate();
            }
            return;
        }
        if (gameEndResult.isGameEnded) {
            this.applyGameEndState(cleanState);
        }
    }

    /**
     * Apply a local state update immediately (e.g. temple purchase).
     * Bypasses the queue so the UI updates right away and is not blocked by replay.
     */
    applyLocalUpdate(updatedState: GameStateData): void {
        const cleanState = clearBattleState(updatedState);
        this.applyStateToStores(cleanState);
        turnManager.updateGameState(cleanState);
        this.getMoveSystem()?.updateGameState(cleanState);
        this.lastRawState = cleanState;
    }

    /**
     * Process queued updates one at a time.
     * Banner sequencing: show other player's banner first, replay moves, then "your turn" when applicable.
     */
    private async processNextUpdate() {
        if (this.destroyed) {
            this.isProcessingUpdate = false;
            this.resolveQueueDrained();
            return;
        }
        if (this.shouldSkipUpdate()) {
            if (this.updateQueue.length === 0) {
                this.isProcessingUpdate = false;
                this.resolveQueueDrained();
            } else if (!this.lastRawState || this.isBattleInProgressCallback?.()) {
                setTimeout(() => this.processNextUpdate(), 100);
            }
            return;
        }

        this.isProcessingUpdate = true;
        const item = this.updateQueue.shift();
        if (!item) {
            this.isProcessingUpdate = false;
            this.resolveQueueDrained();
            this.processNextUpdate();
            return;
        }

        const isEndTurnItem = 'state' in item && 'stateBefore' in item;
        const cleanState = clearBattleState(isEndTurnItem ? item.state : item);
        const currentState = isEndTurnItem
            ? clearBattleState(cloneGameState(item.stateBefore))
            : this.lastRawState;

        if (
            !isEndTurnItem &&
            this.turnNumberAfterEndTurnReplay !== null &&
            (cleanState.turnNumber ?? 0) === this.turnNumberAfterEndTurnReplay &&
            cleanState.currentPlayerSlot !== this.playerSlotIndex
        ) {
            this.isProcessingUpdate = false;
            this.processNextUpdate();
            return;
        }
        this.turnNumberAfterEndTurnReplay = null;

        if (currentState && this.isStaleUpdate(currentState, cleanState)) {
            this.isProcessingUpdate = false;
            this.processNextUpdate();
            return;
        }

        const gameEndResult = checkGameEnd(cleanState, cleanState.players || []);
        if (gameEndResult.isGameEnded) {
            cleanState.endResult = gameEndResult.winner;
        }

        const ctx = this.getUpdateContext(currentState, cleanState, cleanState);

        const shouldDeferGameEndForReplay =
            gameEndResult.isGameEnded &&
            isEndTurnItem &&
            currentState &&
            this.findIntermediateAiSlots(currentState, cleanState).length > 0;
        if (gameEndResult.isGameEnded && !shouldDeferGameEndForReplay) {
            this.applyGameEndState(cleanState);
            return;
        }

        // Clear stale replay-banner dedup on reconnect (no currentState) so replays show banners.
        // Don't clear on normal turn transitions — that would cause the banner to re-show
        // for the player who just finished their turn.
        if (ctx.isNewTurn && !currentState) {
            turnManager.clearReplayBannerTracking();
        }

        if (!ctx.willReplayTurn) {
            this.checkForEliminations(cleanState);
        }

        if (ctx.willReplayTurn && ctx.previousPlayerSlot !== undefined) {
            let replayAlreadyHandled = false;
            if (ctx.replayAfterOurEndTurn) {
                const aiSlots = this.findIntermediateAiSlots(currentState!, cleanState);
                if (aiSlots.length > 0) {
                    turnManager.hideBanner();
                    turnManager.clearReplayBannerTracking();
                    turnManager.updateGameState(currentState!);
                    this.applyStateToStores(currentState!);
                    this.getMoveSystem()?.updateGameState(currentState!);
                    this.lastRawState = currentState!;
                    await waitForNextFrame();
                    GameStateUpdater.isReplayingMoves = true;
                    await this.moveReplayer.replayMovesGroupedByPlayer(
                        cleanState,
                        currentState!,
                        aiSlots,
                        (slot) => turnManager.showReplayBannerForPlayer(slot),
                        (slot) => turnManager.setReplayingPlayerSlot(null)
                    );
                    GameStateUpdater.isReplayingMoves = false;
                    turnManager.clearReplayBannerTracking();
                    replayAlreadyHandled = true;
                    this.turnNumberAfterEndTurnReplay = cleanState.turnNumber ?? null;
                }
            }
            if (this.destroyed) {
                this.isProcessingUpdate = false;
                this.resolveQueueDrained();
                return;
            }
            if (gameEndResult.isGameEnded && replayAlreadyHandled) {
                this.applyGameEndState(cleanState);
                return;
            }
            await this.handleOtherPlayerMove(
                cleanState,
                cleanState,
                currentState!,
                ctx.previousPlayerSlot,
                ctx.isNewTurn,
                ctx.isNowMyTurn,
                ctx.newlyEliminatedThisTurn,
                ctx.replayAfterOurEndTurn,
                replayAlreadyHandled
            );
        } else if (ctx.isNewTurn && ctx.isNowMyTurn) {
            await this.handleDirectTurnTransitionToMe(cleanState);
        } else if (ctx.isNewTurn) {
            this.handleTurnTransitionToOtherPlayer(cleanState);
        } else {
            this.handleLocalPlayerMove(cleanState);
        }
        if (this.destroyed) {
            this.isProcessingUpdate = false;
            this.resolveQueueDrained();
            return;
        }
        this.getMoveSystem()?.updateGameState(cleanState);
        this.lastRawState = cleanState;
        this.processNextUpdate();
    }

    /**
     * Check if we're currently replaying AI moves
     * Used to prevent animation states from contaminating game state
     */
    static isCurrentlyReplayingMoves(): boolean {
        return GameStateUpdater.isReplayingMoves;
    }
}

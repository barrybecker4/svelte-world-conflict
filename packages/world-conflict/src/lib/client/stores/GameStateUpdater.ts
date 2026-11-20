import type { Writable } from 'svelte/store';
import type { ITurnManager } from '#lib/client/stores/TurnManager.js';
import type { MoveSystem } from '#lib/game/mechanics/MoveSystem.js';
import { MoveReplayer } from '#lib/client/feedback/MoveReplayer.js';
import { waitForNextFrame } from '#lib/client/feedback/utils.js';
import type { GameStateData, Player, Region } from '#lib/game/entities/gameTypes.js';
import type { WorldConflictAction } from '#lib/game/actions/types.js';
import type { MoveMetadata } from '#lib/server/storage/types.js';
import { PlayerEliminationService } from '#lib/game/mechanics/PlayerEliminationService.js';
import { clearBattleState, cloneGameState } from '#lib/game/utils/GameStateUtils.js';
import { stripAnimationFlagsFromState } from '#lib/client/feedback/moveStateApplier.js';
import { dispatchGameEvent } from '#lib/client/feedback/utils.js';
import { checkGameEnd } from '#lib/game/mechanics/endGameLogic.js';
import { getUpdateContext, findIntermediateAiSlots } from './updateContext';
import { TurnTransitionHandler } from './TurnTransitionHandler';

/** Normalized queue item: state plus optional stateBefore for end-turn replay. */
export type QueueItem = {
    state: GameStateData;
    stateBefore?: GameStateData;
    action?: WorldConflictAction;
    aiReplayMoves?: MoveMetadata[];
    /** Same-seq snapshot deferred until prior gameActions finish replaying. */
    checkpoint?: boolean;
};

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
    private isReplayingMoves = false;
    private queueDrainedResolvers: Array<() => void> = [];
    /** When true, do not process the queue (end-turn in progress); capture state and push response with stateBefore. */
    private endTurnInProgress = false;
    /** After we replay AI moves from end-turn response, skip WebSocket updates for this turn until we see our turn again (avoids double replay when not first player). */
    private turnNumberAfterEndTurnReplay: number | null = null;
    private turnTransitionHandler: TurnTransitionHandler;
    /** actionSeq of our latest end-turn response; queued "your turn" states older than it are stale. */
    private endTurnResponseSeq = -1;

    constructor(
        private gameStateStore: Writable<GameStateData | null>,
        private regionsStore: Writable<Region[]>,
        private playersStore: Writable<Player[]>,
        private eliminationBannersStore: Writable<number[]>,
        private playerSlotIndex: number,
        private getMoveSystem: () => MoveSystem | null,
        private moveReplayer: MoveReplayer,
        private showEliminationBanner: (playerSlotIndex: number) => void,
        private turnManager: ITurnManager
    ) {
        this.turnTransitionHandler = new TurnTransitionHandler({
            moveReplayer,
            playerSlotIndex,
            turnManager,
            applyStateToStores: (cleanState: GameStateData) => this.applyStateToStores(cleanState),
            updateUiState: (cleanState: GameStateData) => this.updateUiState(cleanState),
            showEliminationBanner,
            isDestroyed: () => this.destroyed,
            isSuperseded: (state: GameStateData) => this.isSuperseded(state),
            setReplayingMoves: (value: boolean) => this.setReplayingMoves(value),
            getOnTurnReadyCallback: () => this.onTurnReadyCallback,
            getTriggerAiProcessingCallback: () => this.triggerAiProcessingCallback
        });
    }

    private setReplayingMoves(value: boolean): void {
        this.isReplayingMoves = value;
    }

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
     * The state predates our own end turn, e.g. a "your turn" checkpoint queued while the
     * end-turn request froze the queue, or a turn banner still waiting when we ended the turn.
     */
    private isSuperseded(state: GameStateData): boolean {
        return (state.actionSeq ?? 0) < this.endTurnResponseSeq;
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
        this.updateQueue.push({ state: updatedState });
        if (!this.isProcessingUpdate && !this.endTurnInProgress) {
            this.processNextUpdate();
        }
    }

    /**
     * Handle one authoritative gameAction (action-sync). Queued like snapshots for battle replay ordering.
     */
    handleGameAction(previousState: GameStateData, newState: GameStateData, action: WorldConflictAction): void {
        if (this.destroyed || this.endTurnInProgress) return;
        this.updateQueue.push({ state: newState, stateBefore: previousState, action });
        if (!this.isProcessingUpdate) {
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
        stateAfterHuman: GameStateData | null = null,
        aiReplayMoves?: MoveMetadata[]
    ): void {
        this.endTurnInProgress = false;
        this.endTurnResponseSeq = Math.max(this.endTurnResponseSeq, newState.actionSeq ?? 0);
        const cleanState = clearBattleState(newState);
        const gameEndResult = checkGameEnd(cleanState, cleanState.players || []);
        if (gameEndResult.isGameEnded) {
            cleanState.endResult = gameEndResult.winner;
        }
        const baseline = stateAfterHuman ?? stateBeforeEndTurn;
        if (baseline) {
            this.updateQueue.unshift({
                state: cleanState,
                stateBefore: clearBattleState(cloneGameState(baseline)) as GameStateData,
                aiReplayMoves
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
        this.turnManager.updateGameState(cleanState);
        this.getMoveSystem()?.updateGameState(cleanState);
        this.lastRawState = cleanState;
    }

    /**
     * Whether gameAction replays or other queued updates are still pending.
     */
    hasPendingUpdates(): boolean {
        return this.updateQueue.length > 0 || this.isProcessingUpdate;
    }

    /**
     * Queue a same-seq snapshot checkpoint to run after pending gameAction replays.
     */
    enqueueSnapshotCheckpoint(updatedState: GameStateData): void {
        if (this.destroyed) return;
        this.updateQueue.push({ state: clearBattleState(updatedState), checkpoint: true });
        if (!this.isProcessingUpdate && !this.endTurnInProgress) {
            this.processNextUpdate();
        }
    }

    private stateMatchesCheckpoint(cleanState: GameStateData): boolean {
        if (!this.lastRawState) return false;
        return (
            this.lastRawState.currentPlayerSlot === cleanState.currentPlayerSlot &&
            (this.lastRawState.actionSeq ?? 0) === (cleanState.actionSeq ?? 0)
        );
    }

    private finishQueueItem(): void {
        this.isProcessingUpdate = false;
        this.resolveQueueDrained();
        this.processNextUpdate();
    }

    private async processCheckpointUpdate(cleanState: GameStateData): Promise<void> {
        if (this.stateMatchesCheckpoint(cleanState)) {
            this.finishQueueItem();
            return;
        }

        const isMyTurn = cleanState.currentPlayerSlot === this.playerSlotIndex;
        this.turnManager.setReplayingPlayerSlot(null);

        if (isMyTurn) {
            await this.turnTransitionHandler.handleDirectTurnTransitionToMe(cleanState);
        } else {
            this.turnManager.clearReplayBannerTracking();
            this.turnManager.updatePlayerSlotTracking(cleanState.currentPlayerSlot);
            this.applyStateToStores(cleanState);
            this.turnManager.updateGameState(cleanState);
        }

        if (this.destroyed) {
            this.abortActionUpdate();
            return;
        }

        this.getMoveSystem()?.updateGameState(cleanState);
        this.lastRawState = cleanState;
        this.finishQueueItem();
    }

    /**
     * Idempotent snapshot at the same actionSeq as the last applied gameAction.
     * Ensures "your turn" UX when the endTurn action was applied in the sync client but
     * the observer queue missed the transition (e.g. battle replay deferral).
     * Prefer enqueueSnapshotCheckpoint when gameActions are still replaying.
     */
    applySnapshotCheckpoint(updatedState: GameStateData): void {
        const cleanState = clearBattleState(updatedState);
        if (this.stateMatchesCheckpoint(cleanState)) return;

        const isMyTurn = cleanState.currentPlayerSlot === this.playerSlotIndex;

        this.turnManager.setReplayingPlayerSlot(null);

        if (isMyTurn) {
            void this.turnTransitionHandler.handleDirectTurnTransitionToMe(cleanState).then(() => {
                if (this.destroyed || this.isSuperseded(cleanState)) return;
                this.getMoveSystem()?.updateGameState(cleanState);
                this.lastRawState = cleanState;
            });
            return;
        }

        this.turnManager.clearReplayBannerTracking();
        this.turnManager.updatePlayerSlotTracking(cleanState.currentPlayerSlot);
        this.applyStateToStores(cleanState);
        this.turnManager.updateGameState(cleanState);
        this.getMoveSystem()?.updateGameState(cleanState);
        this.lastRawState = cleanState;
    }

    private syncAuthoritativeStateToUi(state: GameStateData | null | undefined): void {
        if (!state) return;
        const clean = clearBattleState(state);
        stripAnimationFlagsFromState(clean);
        this.applyStateToStores(clean);
        this.turnManager.updateGameState(clean);
        dispatchGameEvent('battleStateUpdate', { gameState: clean });
        this.lastRawState = clean;
    }

    /** Defer action replay while a local battle animation is in progress. */
    private shouldDeferActionProcessing(): boolean {
        return !!this.isBattleInProgressCallback?.();
    }

    private abortActionUpdate(): void {
        this.isProcessingUpdate = false;
        this.resolveQueueDrained();
    }

    /**
     * Process one gameAction from the action-sync queue.
     */
    private async processActionUpdate(item: QueueItem): Promise<void> {
        if (!item.stateBefore) {
            this.updateQueue.unshift(item);
            this.abortActionUpdate();
            setTimeout(() => this.processNextUpdate(), 100);
            return;
        }
        if (this.shouldDeferActionProcessing()) {
            this.updateQueue.unshift(item);
            this.abortActionUpdate();
            setTimeout(() => this.processNextUpdate(), 100);
            return;
        }

        const cleanState = clearBattleState(item.state);
        const previousState = clearBattleState(cloneGameState(item.stateBefore));
        const action = item.action!;

        if (action.type === 'endTurn') {
            const endingSlot = action.slotIndex;
            const isMyTurnNext = cleanState.currentPlayerSlot === this.playerSlotIndex;

            this.turnManager.setReplayingPlayerSlot(null);

            // Show replay banner for the player who ended (deduped if moves already replayed).
            if (endingSlot !== this.playerSlotIndex) {
                await this.turnManager.showReplayBannerForPlayer(endingSlot);
                if (this.destroyed) {
                    this.abortActionUpdate();
                    return;
                }
            }

            if (isMyTurnNext) {
                await this.turnTransitionHandler.handleDirectTurnTransitionToMe(cleanState);
            } else {
                this.turnManager.clearReplayBannerTracking();
                this.turnManager.updatePlayerSlotTracking(cleanState.currentPlayerSlot);
                this.updateUiState(cleanState);
            }

            if (this.destroyed) {
                this.abortActionUpdate();
                return;
            }

            this.checkForEliminations(cleanState);
            this.applyStateToStores(cleanState);
            this.getMoveSystem()?.updateGameState(cleanState);
            this.lastRawState = cleanState;
        } else {
            const actingSlot = action.slotIndex;
            const isOtherPlayer = actingSlot !== this.playerSlotIndex;

            if (isOtherPlayer) {
                await this.turnManager.showReplayBannerForPlayer(actingSlot);
                if (this.destroyed) {
                    this.abortActionUpdate();
                    return;
                }
                this.setReplayingMoves(true);
                await this.moveReplayer.replayAction(previousState, cleanState, action);
                this.setReplayingMoves(false);
                this.turnManager.setReplayingPlayerSlot(null);
            }

            if (this.destroyed) {
                this.abortActionUpdate();
                return;
            }

            this.checkForEliminations(cleanState);
            if (isOtherPlayer && action.type === 'armyMove') {
                this.syncAuthoritativeStateToUi(cleanState);
            } else {
                this.applyStateToStores(cleanState);
                this.lastRawState = cleanState;
            }
            this.getMoveSystem()?.updateGameState(cleanState);
        }

        this.finishQueueItem();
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
                // Keep isProcessingUpdate true so whenQueueDrained() does not resolve while we wait.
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

        const cleanState = clearBattleState(item.state);

        if (this.isSuperseded(cleanState)) {
            this.finishQueueItem();
            return;
        }

        if (item.checkpoint) {
            await this.processCheckpointUpdate(cleanState);
            return;
        }

        if (item.action) {
            await this.processActionUpdate(item);
            return;
        }

        const isEndTurnItem = item.stateBefore !== undefined;
        const currentState =
            isEndTurnItem && item.stateBefore ? clearBattleState(cloneGameState(item.stateBefore)) : this.lastRawState;

        // Skip any WebSocket update from the round we already replayed (end-turn batch).
        // Use <= so we skip all intermediate AI states (same turn number until round completes).
        if (
            !isEndTurnItem &&
            this.turnNumberAfterEndTurnReplay !== null &&
            (cleanState.turnNumber ?? 0) <= this.turnNumberAfterEndTurnReplay &&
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

        const ctx = getUpdateContext(this.playerSlotIndex, currentState, cleanState, cleanState);

        // For end-turn items, stateAfterHuman shifts currentPlayerSlot to the next AI,
        // so findIntermediateAiSlots would miss that first AI. Use our own slot as the
        // reference point so it walks from our slot+1 through all AIs to the final state's player.
        const aiSlotRefState =
            isEndTurnItem && currentState ? { ...currentState, currentPlayerSlot: this.playerSlotIndex } : currentState;
        const shouldDeferGameEndForReplay =
            gameEndResult.isGameEnded &&
            isEndTurnItem &&
            aiSlotRefState &&
            findIntermediateAiSlots(this.playerSlotIndex, aiSlotRefState, cleanState).length > 0;
        if (gameEndResult.isGameEnded && !shouldDeferGameEndForReplay) {
            this.applyGameEndState(cleanState);
            return;
        }

        // Clear stale replay-banner dedup on reconnect (no currentState) so replays show banners.
        // Don't clear on normal turn transitions — that would cause the banner to re-show
        // for the player who just finished their turn.
        if (ctx.isNewTurn && !currentState) {
            this.turnManager.clearReplayBannerTracking();
        }

        if (!ctx.willReplayTurn) {
            this.checkForEliminations(cleanState);
        }

        if (ctx.willReplayTurn && ctx.previousPlayerSlot !== undefined) {
            const noTurnTransition =
                !!currentState &&
                (cleanState.turnNumber ?? 0) === (currentState.turnNumber ?? 0) &&
                cleanState.currentPlayerSlot === currentState.currentPlayerSlot;
            let replayAlreadyHandled = noTurnTransition;
            if (isEndTurnItem || ctx.replayAfterOurEndTurn) {
                const aiSlots = findIntermediateAiSlots(this.playerSlotIndex, aiSlotRefState!, cleanState);
                if (aiSlots.length > 0) {
                    this.turnManager.hideBanner();
                    this.turnManager.clearReplayBannerTracking();
                    this.turnManager.updateGameState(currentState!);
                    this.applyStateToStores(currentState!);
                    this.getMoveSystem()?.updateGameState(currentState!);
                    this.lastRawState = currentState!;
                    await waitForNextFrame();
                    this.setReplayingMoves(true);
                    await this.moveReplayer.replayMovesGroupedByPlayer(
                        cleanState,
                        currentState!,
                        aiSlots,
                        slot => this.turnManager.showReplayBannerForPlayer(slot),
                        slot => this.turnManager.setReplayingPlayerSlot(null),
                        item.aiReplayMoves
                    );
                    this.syncAuthoritativeStateToUi(cleanState);
                    this.setReplayingMoves(false);
                    this.turnManager.clearReplayBannerTracking();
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
            await this.turnTransitionHandler.handleOtherPlayerMove(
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
            await this.turnTransitionHandler.handleDirectTurnTransitionToMe(cleanState);
        } else if (ctx.isNewTurn) {
            this.turnTransitionHandler.handleTurnTransitionToOtherPlayer(cleanState);
        } else {
            this.turnTransitionHandler.handleLocalPlayerMove(cleanState);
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
     * Check if we're currently replaying AI moves.
     * Used to prevent animation states from contaminating game state.
     */
    isCurrentlyReplayingMoves(): boolean {
        return this.isReplayingMoves;
    }
}

import type { MoveState, MoveAction } from './moveTypes';
import {
    IDLE,
    SELECT_SOURCE,
    ADJUST_SOLDIERS,
    SELECT_TARGET,
    BUILD,
    RESET,
    CANCEL,
    CONFIRM_MOVE,
    ENTER_BUILD_MODE
} from './moveConstants';
import type { GameStateData } from '#lib/game/entities/gameTypes.js';
import { logger } from 'multiplayer-framework/shared';
import { canSelectSourceRegion, canSelectTargetRegion, getValidTargetRegions } from './moveSystemValidation';

export class MoveSystem {
    private state: MoveState;
    private gameState: GameStateData;
    private onMoveComplete?: (from: number, to: number, soldiers: number) => Promise<void>;
    private onStateChange?: (state: MoveState) => void;

    constructor(
        gameState: GameStateData,
        onMoveComplete?: (from: number, to: number, soldiers: number) => Promise<void>,
        onStateChange?: (state: MoveState) => void
    ) {
        this.gameState = gameState;
        this.onMoveComplete = onMoveComplete;
        this.onStateChange = onStateChange;

        this.state = {
            mode: IDLE,
            sourceRegion: null,
            targetRegion: null,
            buildRegion: null,
            selectedSoldierCount: 0,
            maxSoldiers: 0,
            availableMoves: 3,
            isMoving: false
        };
    }

    /**
     * Main entry point for handling region clicks
     */
    handleRegionClick(regionIndex: number): void {
        switch (this.state.mode) {
            case IDLE:
                this.selectSourceRegion(regionIndex);
                break;

            case SELECT_SOURCE:
                this.selectSourceRegion(regionIndex);
                break;

            case ADJUST_SOLDIERS:
                // Click during soldier adjustment = cancel
                this.cancelMove();
                break;

            case SELECT_TARGET: {
                const sourceRegionIndex = this.state.sourceRegion;
                const sourceRegion =
                    sourceRegionIndex !== null
                        ? this.gameState.regions.find(r => r.index === sourceRegionIndex)
                        : undefined;
                const neighbors = Array.isArray(sourceRegion?.neighbors) ? sourceRegion.neighbors : [];
                const isAdjacent = neighbors.includes(regionIndex);

                // Adjacent (including own territories) → choose as move target.
                // Non-adjacent owned region with soldiers → switch source selection.
                // Anything else → cancel so target outlines cannot linger or expand.
                if (isAdjacent) {
                    this.selectTargetRegion(regionIndex);
                } else if (canSelectSourceRegion(this.gameState, regionIndex)) {
                    this.selectSourceRegion(regionIndex);
                } else {
                    this.cancelMove();
                }
                break;
            }

            case BUILD:
                // Building mode - ignore region clicks or cancel
                this.cancelMove();
                break;

            default:
                logger.warn('Unknown mode:', this.state.mode);
        }
    }

    /**
     * Process an action (called from UI or internal state transitions)
     */
    processAction(action: MoveAction): void {
        switch (action.type) {
            case SELECT_SOURCE:
                if (action.payload?.regionIndex !== undefined) {
                    this.selectSourceRegion(action.payload.regionIndex);
                }
                break;

            case ADJUST_SOLDIERS:
                if (action.payload?.soldierCount !== undefined) {
                    this.adjustSoldierCount(action.payload.soldierCount);
                }
                break;

            case SELECT_TARGET:
                if (action.payload?.regionIndex !== undefined) {
                    this.selectTargetRegion(action.payload.regionIndex);
                }
                break;

            case CONFIRM_MOVE:
                this.confirmMove();
                break;

            case CANCEL:
                this.cancelMove();
                break;

            case RESET:
                this.reset();
                break;

            case ENTER_BUILD_MODE:
                this.enterBuildMode();
                break;

            default: {
                const _exhaustive: never = action.type;
                logger.warn('Unknown action type:', _exhaustive);
            }
        }
    }

    /**
     * Step 1: Select source region
     */
    private selectSourceRegion(regionIndex: number): void {
        if (!canSelectSourceRegion(this.gameState, regionIndex)) {
            return;
        }
        const soldiers = this.gameState.soldiersByRegion[regionIndex] || [];
        this.updateState({
            mode: SELECT_TARGET,
            sourceRegion: regionIndex,
            targetRegion: null,
            buildRegion: null,
            maxSoldiers: soldiers.length,
            selectedSoldierCount: Math.min(soldiers.length, 1),
            isMoving: false,
            availableMoves: this.state.availableMoves
        });
    }

    /**
     * Handle temple click - enters BUILD mode
     */
    handleTempleClick(regionIndex: number): void {
        const currentPlayerSlot = this.gameState.currentPlayerSlot;
        const owner = this.gameState.ownersByRegion[regionIndex];

        if (owner !== currentPlayerSlot) {
            return;
        }

        const temple = this.gameState.templesByRegion[regionIndex];
        if (!temple) {
            return;
        }

        this.updateState({
            mode: BUILD,
            sourceRegion: null,
            targetRegion: null,
            buildRegion: regionIndex,
            selectedSoldierCount: 0,
            maxSoldiers: 0,
            isMoving: false,
            availableMoves: this.state.availableMoves
        });
    }

    /**
     * Step 2: Adjust soldier count
     */
    private adjustSoldierCount(count: number): void {
        if (count < 1 || count > this.state.maxSoldiers) {
            logger.warn('Invalid soldier count:', count);
            return;
        }

        this.updateState({
            ...this.state,
            selectedSoldierCount: count,
            isMoving: true
        });
        this.executeMove();
    }

    /**
     * Step 3: Select target region
     */
    private selectTargetRegion(regionIndex: number): void {
        const result = canSelectTargetRegion(this.gameState, this.state, regionIndex);
        if (result.shouldCancel) {
            this.cancelMove();
        }
        if (!result.valid) {
            if (this.state.sourceRegion === null) {
                logger.error('No source region selected');
            }
            return;
        }
        this.updateState({
            ...this.state,
            targetRegion: regionIndex,
            mode: ADJUST_SOLDIERS,
            isMoving: false
        });
    }

    /**
     * Execute the move
     */
    private async executeMove(): Promise<void> {
        const { sourceRegion, targetRegion, selectedSoldierCount } = this.state;

        if (sourceRegion === null || targetRegion === null) {
            logger.error('Cannot execute move - missing source or target');
            return;
        }

        try {
            if (this.onMoveComplete) {
                await this.onMoveComplete(sourceRegion, targetRegion, selectedSoldierCount);
            }

            this.updateState({
                mode: IDLE,
                sourceRegion: null,
                targetRegion: null,
                buildRegion: null,
                selectedSoldierCount: 0,
                maxSoldiers: 0,
                availableMoves: Math.max(0, this.state.availableMoves - 1),
                isMoving: false
            });
        } catch (error) {
            logger.error('Move execution failed:', error);
            this.cancelMove();
        }
    }

    /**
     * Confirm the current move
     */
    private confirmMove(): void {
        if (
            this.state.mode === ADJUST_SOLDIERS &&
            this.state.sourceRegion !== null &&
            this.state.targetRegion !== null
        ) {
            // Execute the move with the selected soldier count
            this.updateState({
                ...this.state,
                isMoving: true
            });
            this.executeMove();
        }
    }

    /**
     * Cancel the current move
     */
    private cancelMove(): void {
        this.updateState({
            mode: IDLE,
            sourceRegion: null,
            targetRegion: null,
            buildRegion: null,
            selectedSoldierCount: 0,
            maxSoldiers: 0,
            isMoving: false,
            availableMoves: this.state.availableMoves
        });
    }

    /**
     * Reset the move system
     */
    reset(): void {
        this.updateState({
            mode: IDLE,
            sourceRegion: null,
            targetRegion: null,
            buildRegion: null,
            selectedSoldierCount: 0,
            maxSoldiers: 0,
            availableMoves: 3,
            isMoving: false
        });
    }

    /**
     * Enter build mode
     */
    private enterBuildMode(): void {
        this.updateState({
            mode: BUILD,
            sourceRegion: null,
            targetRegion: null,
            buildRegion: null,
            selectedSoldierCount: 0,
            maxSoldiers: 0,
            isMoving: false,
            availableMoves: this.state.availableMoves
        });
    }

    /**
     * Update game state reference
     */
    updateGameState(newGameState: GameStateData): void {
        this.gameState = newGameState;
    }

    /**
     * Get current state
     */
    getState(): MoveState {
        return { ...this.state };
    }

    /**
     * Get valid target regions for the currently selected source region
     * Returns empty array if no source selected or source is invalid
     */
    getValidTargetRegions(): number[] {
        if (this.state.sourceRegion === null) return [];
        return getValidTargetRegions(this.gameState, this.state.sourceRegion);
    }

    /**
     * Update state and notify listeners
     */
    private updateState(newState: MoveState): void {
        this.state = { ...newState };

        if (this.onStateChange) {
            this.onStateChange(this.state);
        }
    }
}

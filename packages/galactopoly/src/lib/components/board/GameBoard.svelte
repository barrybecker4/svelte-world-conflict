<script lang="ts">
    import type { GalactopolyGameStateData, BoardSpace as BoardSpaceType } from '#lib/game/entities/gameTypes.js';
    import { BOARD_LAYOUT } from '#lib/game/constants/boardLayout.js';
    import { isPlayerAnimating, movementAnimations } from '#lib/client/stores/movementAnimationStore.js';
    import { fromStore } from 'svelte/store';
    import {
        isCorner,
        getSpaceTypeColor,
        getSpaceportBannerColor,
        getPropertyColor,
        getPropertyPrice
    } from '#lib/utils/boardLayoutUtils.js';
    import { logger } from 'multiplayer-framework/shared';
    import BoardSpace from './BoardSpace.svelte';
    import BoardCenter from './BoardCenter.svelte';
    import DiagonalPrisonOverlay from './DiagonalPrisonOverlay.svelte';
    import TokenPointerArrow from './TokenPointerArrow.svelte';
    import {
        shouldShowTokenArrow,
        getTokenArrowPosition,
        resolveActiveMovementAnimation,
        snapshotActiveMovement,
        getArrowPositionFromSnapshot
    } from '#lib/utils/tokenPointerArrow.js';

    let {
        gameState = $bindable(null),
        playerSlotIndex = 0,
        onRollDice = null,
        onEndTurn = null,
        onJailAction = null,
        hasPendingAction = false,
        isProcessingDice = false,
        isProcessingEndTurn = false,
        onPropertyClick = null,
        hoveredPropertyId = null,
        visibleEliminatedPlayers = new Set<number>()
    }: {
        gameState?: GalactopolyGameStateData | null;
        playerSlotIndex?: number;
        onRollDice?: (() => void) | null;
        onEndTurn?: (() => void) | null;
        onJailAction?: ((action: 'pay' | 'use-card' | 'roll-doubles') => void) | null;
        hasPendingAction?: boolean;
        isProcessingDice?: boolean;
        isProcessingEndTurn?: boolean;
        onPropertyClick?: ((propertyId: number) => void) | null;
        hoveredPropertyId?: number | null;
        visibleEliminatedPlayers?: Set<number>;
    } = $props();

    const board = $derived(gameState?.board || BOARD_LAYOUT);
    const players = $derived(gameState?.players || []);
    const playerPositions = $derived(gameState?.playerPositions || {});

    // fromStore so phase/position updates invalidate $derived (in-place mutates alone do not).
    const animationsFromStore = fromStore(movementAnimations);
    const animationsStore = $derived(animationsFromStore.current);

    // Create effective player positions that use animated positions when available
    // This reactive statement will update whenever animations or playerPositions change
    const effectivePlayerPositions = $derived(
        (() => {
            const effective: Record<number, number> = {};
            // Access animations to make this reactive to store updates
            const currentAnimations = animationsStore;

            for (const player of players) {
                // Check for active animation for this player
                let animatedPos: number | null = null;
                let useAnimatedPosition = false;

                for (const anim of currentAnimations.values()) {
                    if (
                        anim.replay.playerSlotIndex === player.slotIndex &&
                        anim.phase !== 'done'
                    ) {
                        // queued / dice-rolling: keep piece at starting position
                        // moving: use currentPosition for step-by-step movement
                        if (anim.phase === 'queued' || anim.phase === 'dice-rolling') {
                            animatedPos = anim.replay.fromPosition;
                            useAnimatedPosition = true;
                            logger.debug(
                                `[GameBoard] Player ${player.slotIndex} animating (${anim.phase}), using fromPosition: ${animatedPos}`
                            );
                        } else if (anim.phase === 'moving') {
                            // During movement, use the current animated position
                            animatedPos = anim.currentPosition;
                            useAnimatedPosition = true;
                            logger.debug(
                                `[GameBoard] Player ${player.slotIndex} animating (moving), using currentPosition: ${animatedPos}`
                            );
                        }
                        break;
                    }
                }

                // If we have an active animation, use the animated position
                // Otherwise, use the game state position
                const gameStatePos = playerPositions[player.slotIndex];
                if (gameStatePos === undefined) {
                    logger.warn(`[GameBoard] No position found for player ${player.slotIndex}, using default`);
                    effective[player.slotIndex] = 10; // Default to Hyperwarp
                    continue;
                }

                const finalPos = useAnimatedPosition && animatedPos !== null ? animatedPos : gameStatePos;

                // Validate position is within board bounds (0-39)
                if (finalPos < 0 || finalPos > 39) {
                    logger.warn(
                        `[GameBoard] Invalid position ${finalPos} for player ${player.slotIndex}, using gameState pos ${gameStatePos}`
                    );
                    effective[player.slotIndex] = gameStatePos;
                    continue;
                }

                if (useAnimatedPosition && animatedPos !== null && finalPos !== gameStatePos) {
                    logger.debug(
                        `[GameBoard] Player ${player.slotIndex} using animated pos ${finalPos} instead of gameState pos ${gameStatePos}`
                    );
                }

                effective[player.slotIndex] = finalPos;
            }

            return effective;
        })()
    );

    function isAnimating(slotIndex: number): boolean {
        return isPlayerAnimating(slotIndex);
    }

    function isDiagonalAnimation(slotIndex: number): boolean {
        // Check if there's an active animation that's diagonal
        for (const anim of animationsStore.values()) {
            if (anim.replay.playerSlotIndex === slotIndex && anim.phase !== 'done' && anim.replay.isDiagonal) {
                return true;
            }
        }
        return false;
    }

    // Snapshot active anim so phase/position changes invalidate dependents (Object.is).
    const activeMovementSnapshot = $derived.by(() =>
        snapshotActiveMovement(resolveActiveMovementAnimation(animationsStore.values()))
    );
    const activeMovementReplay = $derived.by(() => {
        if (!activeMovementSnapshot) return null;
        return animationsStore.get(activeMovementSnapshot.replayId)?.replay ?? null;
    });

    const currentTurnSlotIndex = $derived.by(() => {
        if (activeMovementSnapshot) return activeMovementSnapshot.playerSlotIndex;
        return gameState?.currentPlayerSlot ?? 0;
    });

    const currentTurnPlayer = $derived(players.find(p => p.slotIndex === currentTurnSlotIndex) || null);
    const diceColor = $derived(currentTurnPlayer?.color || '#60a5fa');
    const diceValues = $derived.by(() => {
        if (activeMovementReplay?.diceRoll) {
            return [activeMovementReplay.diceRoll.die1, activeMovementReplay.diceRoll.die2];
        }
        return gameState?.lastDiceRoll ? [gameState.lastDiceRoll.die1, gameState.lastDiceRoll.die2] : [];
    });
    const showDice = $derived.by(() => {
        if (activeMovementReplay?.diceRoll) return true;
        return !!(gameState?.hasRolled && gameState?.lastDiceRoll && diceValues.length > 0);
    });

    // Organize board spaces into rows for display
    // Standard Monopoly layout: corners in rows, columns are spaces between corners
    // Bottom row: positions 0-10 (11 spaces, corners at 0 and 10)
    // Right column: positions 11-19 (9 spaces, between corners 10 and 20)
    // Top row: positions 20-30 (11 spaces, corners at 20 and 30)
    // Left column: positions 31-39 (9 spaces, between corners 30 and 0)

    const topRow = $derived(
        board.filter(s => s.position >= 20 && s.position <= 30).sort((a, b) => a.position - b.position)
    );
    const rightColumn = $derived(
        board.filter(s => s.position >= 11 && s.position <= 19).sort((a, b) => a.position - b.position)
    );
    const bottomRow = $derived(
        board.filter(s => s.position >= 0 && s.position <= 10).sort((a, b) => a.position - b.position)
    );
    const leftColumn = $derived(
        board.filter(s => s.position >= 31 && s.position <= 39).sort((a, b) => b.position - a.position)
    );

    // Check if player is the current player
    function isCurrentPlayer(slotIndex: number): boolean {
        return gameState?.currentPlayerSlot === slotIndex;
    }

    // Get player color by slot index
    function getPlayerColorBySlot(slotIndex: number): string {
        const player = players.find(p => p.slotIndex === slotIndex);
        return player?.color || '#6b7280';
    }

    // Active diagonal (go-to-prison) animation: show token in overlay, hide on spaces
    const diagonalOverlayAnimation = $derived.by(() => {
        for (const anim of animationsStore.values()) {
            if (anim.phase === 'moving' && anim.replay.isDiagonal) {
                const p = players.find(pl => pl.slotIndex === anim.replay.playerSlotIndex);
                if (p) {
                    return {
                        player: p,
                        fromPosition: anim.replay.fromPosition,
                        toPosition: anim.replay.toPosition
                    };
                }
            }
        }
        return null;
    });
    const playersInDiagonalOverlay = $derived(
        diagonalOverlayAnimation ? new Set([diagonalOverlayAnimation.player.slotIndex]) : new Set<number>()
    );

    let boardWrapperRef: HTMLDivElement | null = $state(null);

    const showTokenArrow = $derived(
        shouldShowTokenArrow({
            turnSlot: currentTurnSlotIndex,
            eliminatedPlayers: gameState?.eliminatedPlayers,
            animPhase: activeMovementSnapshot?.phase ?? null
        })
    );
    const tokenArrowPosition = $derived.by(() => {
        if (activeMovementSnapshot) {
            return getArrowPositionFromSnapshot(activeMovementSnapshot);
        }
        return getTokenArrowPosition(currentTurnSlotIndex, effectivePlayerPositions);
    });
</script>

<div class="board-container" data-testid="game-board">
    <div class="board-wrapper" bind:this={boardWrapperRef}>
        <!-- Top row -->
        <div class="board-row top-row">
            {#each topRow as space, index (space.position)}
                <BoardSpace
                    {space}
                    {players}
                    {gameState}
                    playerPositions={effectivePlayerPositions}
                    {isCorner}
                    {isAnimating}
                    {isDiagonalAnimation}
                    {isCurrentPlayer}
                    {getPropertyColor}
                    {getPropertyPrice}
                    {getSpaceTypeColor}
                    {getSpaceportBannerColor}
                    {getPlayerColorBySlot}
                    isLastCorner={isCorner(space.position) && index === topRow.length - 1}
                    onPropertyClick={onPropertyClick ?? undefined}
                    {hoveredPropertyId}
                    {visibleEliminatedPlayers}
                    {playersInDiagonalOverlay}
                />
            {/each}
        </div>

        <div class="board-middle">
            <!-- Left column -->
            <div class="board-column left-column">
                {#each leftColumn as space (space.position)}
                    <BoardSpace
                        {space}
                        {players}
                        {gameState}
                        playerPositions={effectivePlayerPositions}
                        {isCorner}
                        {isAnimating}
                        {isDiagonalAnimation}
                        {isCurrentPlayer}
                        {getPropertyColor}
                        {getPropertyPrice}
                        {getSpaceTypeColor}
                        {getSpaceportBannerColor}
                        {getPlayerColorBySlot}
                        onPropertyClick={onPropertyClick ?? undefined}
                        {hoveredPropertyId}
                        {playersInDiagonalOverlay}
                    />
                {/each}
            </div>

            <!-- Center area -->
            <BoardCenter
                {gameState}
                {playerSlotIndex}
                {currentTurnSlotIndex}
                {onRollDice}
                {onEndTurn}
                {onJailAction}
                {diceValues}
                {diceColor}
                {showDice}
                {hasPendingAction}
                {isProcessingDice}
                {isProcessingEndTurn}
            />

            <!-- Right column -->
            <div class="board-column right-column">
                {#each rightColumn as space (space.position)}
                    <BoardSpace
                        {space}
                        {players}
                        {gameState}
                        playerPositions={effectivePlayerPositions}
                        {isCorner}
                        {isAnimating}
                        {isDiagonalAnimation}
                        {isCurrentPlayer}
                        {getPropertyColor}
                        {getPropertyPrice}
                        {getSpaceTypeColor}
                        {getSpaceportBannerColor}
                        {getPlayerColorBySlot}
                        onPropertyClick={onPropertyClick ?? undefined}
                        {hoveredPropertyId}
                        {playersInDiagonalOverlay}
                    />
                {/each}
            </div>
        </div>

        <!-- Bottom row -->
        <div class="board-row bottom-row">
            {#each bottomRow as space, index (space.position)}
                <BoardSpace
                    {space}
                    {players}
                    {gameState}
                    playerPositions={effectivePlayerPositions}
                    {isCorner}
                    {isAnimating}
                    {isDiagonalAnimation}
                    {isCurrentPlayer}
                    {getPropertyColor}
                    {getPropertyPrice}
                    {getSpaceTypeColor}
                    {getSpaceportBannerColor}
                    {getPlayerColorBySlot}
                    isLastCorner={isCorner(space.position) && index === bottomRow.length - 1}
                    onPropertyClick={onPropertyClick ?? undefined}
                    {hoveredPropertyId}
                    {playersInDiagonalOverlay}
                />
            {/each}
        </div>
        {#if showTokenArrow && boardWrapperRef}
            <TokenPointerArrow {boardWrapperRef} currentPlayerPosition={tokenArrowPosition} visible={showTokenArrow} />
        {/if}
        {#if diagonalOverlayAnimation && boardWrapperRef}
            <DiagonalPrisonOverlay
                boardRef={boardWrapperRef}
                player={diagonalOverlayAnimation.player}
                fromPosition={diagonalOverlayAnimation.fromPosition}
                toPosition={diagonalOverlayAnimation.toPosition}
            />
        {/if}
    </div>
</div>

<style>
    .board-container {
        width: 100%;
        position: relative;
        z-index: 1;
        /* Use smallest viewport dimension so board fits on iPad/Safari when UI chrome is visible; dvh/svh improve fit on iOS */
        --board-max: min(
            calc(100vw - 1rem - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)),
            calc(100vh - 1rem - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)),
            calc(100dvh - 1rem - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)),
            calc(100svh - 1rem - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))
        );
        max-width: var(--board-max);
        max-height: var(--board-max);
        aspect-ratio: 1 / 1;
        margin: 0;
        padding: 0;
        box-sizing: border-box;
        overflow: visible;
        /* Set base font-size that scales with container size - use smaller of vw/vh to match board scaling */
        font-size: clamp(0.35rem, min(1.2vw, 1.2vh), 0.8rem);
    }

    .board-wrapper {
        position: relative;
        display: flex;
        flex-direction: column;
        /*background-color: #1e293b;*/
        border-radius: 0;
        padding: 0.8%;
        --board-gap: 0.4vmin;
        gap: var(--board-gap);
        width: 100%;
        /*height: 100%;*/
        box-sizing: border-box;
        overflow: visible;
    }

    .board-row {
        display: flex;
        gap: var(--board-gap);
        width: 100%;
        flex-shrink: 0;
        margin: 0;
    }

    .board-row.top-row {
        margin-bottom: 0;
    }

    .board-row.bottom-row {
        margin-bottom: 0;
    }

    /* All row spaces should be the same size - calculate based on 11 spaces with gaps */
    .board-row :global(.board-space) {
        width: calc((100% - (10 * var(--board-gap))) / 11);
        flex-shrink: 0;
    }

    .board-middle {
        display: flex;
        gap: var(--board-gap);
        min-height: 0;
        align-items: flex-start;
    }

    .board-column {
        display: flex;
        flex-direction: column;
        gap: var(--board-gap);
        width: calc((100% - (10 * var(--board-gap))) / 11);
        flex-shrink: 0;
    }

    .left-column {
        align-items: flex-start; /* Left-align all spaces including corners */
        justify-content: flex-start;
    }

    .right-column {
        align-items: flex-end; /* Align right column spaces to the right edge */
        justify-content: flex-start;
    }

    /* Column spaces take full width of column */
    .board-column :global(.board-space) {
        width: 100%;
    }
</style>

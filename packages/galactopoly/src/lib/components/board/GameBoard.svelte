<script lang="ts">
import type { GalactopolyGameStateData, BoardSpace as BoardSpaceType } from '$lib/game/entities/gameTypes';
import { BOARD_LAYOUT } from '$lib/game/constants/boardLayout';
import { getPropertyById } from '$lib/game/constants/properties';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';
import { isPlayerAnimating, movementAnimations } from '$lib/client/stores/movementAnimationStore';
import { get } from 'svelte/store';
import BoardSpace from './BoardSpace.svelte';
import BoardCenter from './BoardCenter.svelte';

    let {
        gameState = $bindable(null),
        playerSlotIndex = 0,
        onRollDice = null,
        onEndTurn = null,
        onJailAction = null,
        onBankrupt = null,
        hasPendingAction = false,
        isProcessingDice = false,
        onPropertyClick = null
    }: {
        gameState?: GalactopolyGameStateData | null;
        playerSlotIndex?: number;
        onRollDice?: (() => void) | null;
        onEndTurn?: (() => void) | null;
        onJailAction?: ((action: 'pay' | 'use-card' | 'roll-doubles') => void) | null;
        onBankrupt?: (() => void) | null;
        hasPendingAction?: boolean;
        isProcessingDice?: boolean;
        onPropertyClick?: ((propertyId: number) => void) | null;
    } = $props();

    const board = $derived(gameState?.board || BOARD_LAYOUT);
    const players = $derived(gameState?.players || []);
    const playerPositions = $derived(gameState?.playerPositions || {});

    // Subscribe to movement animations store for reactivity
    // Use $state to track store value and $effect to subscribe
    // Initialize with current store value to avoid race conditions
    let animationsStore = $state(get(movementAnimations));

    $effect(() => {
        const unsubscribe = movementAnimations.subscribe(value => {
            animationsStore = value;
        });
        return unsubscribe;
    });

    // Create effective player positions that use animated positions when available
    // This reactive statement will update whenever animations or playerPositions change
    const effectivePlayerPositions = $derived((() => {
        const effective: Record<number, number> = {};
        // Access animations to make this reactive to store updates
        const currentAnimations = animationsStore;

        players.forEach(player => {
            // Check for active animation for this player
            let animatedPos: number | null = null;
            let useAnimatedPosition = false;

            for (const anim of currentAnimations.values()) {
                if (anim.replay.playerSlotIndex === player.slotIndex && anim.phase !== 'done') {
                    // If animation is in dice-rolling phase, use fromPosition to prevent jumping
                    // If animation is in moving phase, use currentPosition for step-by-step movement
                    if (anim.phase === 'dice-rolling') {
                        // During dice rolling, keep piece at starting position
                        animatedPos = anim.replay.fromPosition;
                        useAnimatedPosition = true;
                        console.log(`[GameBoard] Player ${player.slotIndex} animating (dice-rolling), using fromPosition: ${animatedPos}`);
                    } else if (anim.phase === 'moving') {
                        // During movement, use the current animated position
                        animatedPos = anim.currentPosition;
                        useAnimatedPosition = true;
                        console.log(`[GameBoard] Player ${player.slotIndex} animating (moving), using currentPosition: ${animatedPos}`);
                    }
                    break;
                }
            }

            // If we have an active animation, use the animated position
            // Otherwise, use the game state position
            const gameStatePos = playerPositions[player.slotIndex] ?? 10;
            const finalPos = useAnimatedPosition && animatedPos !== null
                ? animatedPos
                : gameStatePos;

            if (useAnimatedPosition && animatedPos !== null && finalPos !== gameStatePos) {
                console.log(`[GameBoard] Player ${player.slotIndex} using animated pos ${finalPos} instead of gameState pos ${gameStatePos}`);
            }

            effective[player.slotIndex] = finalPos;
        });

        return effective;
    })());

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

    // Dice display state
    // When an animation is active (AI/human movement), keep the UI "current player"
    // pinned to the animating player's slot until the animation completes.
    const activeMovementReplay = $derived.by(() => {
        const anims = animationsStore;
        let newest: import('$lib/game/entities/gameTypes').MovementReplay | null = null;
        for (const anim of anims.values()) {
            if (anim.phase === 'done') continue;
            if (!newest || anim.replay.timestamp > newest.timestamp) {
                newest = anim.replay;
            }
        }
        return newest;
    });

    const currentTurnSlotIndex = $derived.by(() => {
        if (activeMovementReplay) return activeMovementReplay.playerSlotIndex;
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

    const topRow = $derived(board.filter(s => s.position >= 20 && s.position <= 30).sort((a, b) => a.position - b.position));
    const rightColumn = $derived(board.filter(s => s.position >= 11 && s.position <= 19).sort((a, b) => a.position - b.position));
    const bottomRow = $derived(board.filter(s => s.position >= 0 && s.position <= 10).sort((a, b) => a.position - b.position));
    const leftColumn = $derived(board.filter(s => s.position >= 31 && s.position <= 39).sort((a, b) => b.position - a.position));

    // Corner positions (square spaces)
    const CORNER_POSITIONS = [0, 10, 20, 30];

    // Check if a space is a corner
    function isCorner(position: number): boolean {
        return CORNER_POSITIONS.includes(position);
    }

    // Check if player is the current player
    function isCurrentPlayer(slotIndex: number): boolean {
        return gameState?.currentPlayerSlot === slotIndex;
    }

    // Get space type color
    function getSpaceTypeColor(type: string): string {
        switch (type) {
            case 'hyperwarp': return '#4ade80';
            case 'property': return '#60a5fa';
            case 'spaceport': return '#f1f5f9'; // Use default background, we'll use a banner instead
            case 'utility': return '#b7abfa';
            case 'random-events': return '#e88171';
            case 'social-admin': return '#d4a574'; // Beige color
            case 'interstellar-prison': return '#f472b6';
            case 'lottery': return '#fb923c';
            case 'go-to-prison': return '#ef4444';
            case 'wealth-tax': return '#cc3656';
            case 'luxury-tax': return '#cc3646';
            default: return '#94a3b8';
        }
    }

    // Get spaceport banner color (faded green)
    function getSpaceportBannerColor(): string {
        return '#90ee90'; // Faded green
    }

    // Get property color (solar system color) for banner
    function getPropertyColor(space: BoardSpaceType): string | null {
        if (space.type !== 'property' || !space.id) return null;
        const property = getPropertyById(space.id);
        if (!property) return null;

        // Map property colors to banner colors
        const colorMap: Record<string, string> = {
            'brown': '#8b4513',
            'light-blue': '#87ceeb',
            'purple': '#9370db',
            'orange': '#ff8c00',
            'red': '#dc143c',
            'yellow': '#ffd700',
            'green': '#228b22',
            'blue': '#4169e1'
        };
        return colorMap[property.color] || '#60a5fa';
    }

    // Get property price
    function getPropertyPrice(space: BoardSpaceType): number | null {
        if (space.type === 'property' && space.id) {
            const property = getPropertyById(space.id);
            return property?.price || null;
        }
        if (space.type === 'spaceport' && space.id) {
            const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.id === space.id);
            return spaceport?.price || null;
        }
        if (space.type === 'utility' && space.id) {
            const utility = UTILITY_PROPERTIES.find(u => u.id === space.id);
            return utility?.price || null;
        }
        return null;
    }

    // Get player color by slot index
    function getPlayerColorBySlot(slotIndex: number): string {
        const player = players.find(p => p.slotIndex === slotIndex);
        return player?.color || '#6b7280';
    }
</script>

<div class="board-container">
    <div class="board-wrapper">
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
                    getSpaceportBannerColor={getSpaceportBannerColor}
                    {getPlayerColorBySlot}
                    isLastCorner={isCorner(space.position) && index === topRow.length - 1}
                    onPropertyClick={onPropertyClick ?? undefined}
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
                        getSpaceportBannerColor={getSpaceportBannerColor}
                        {getPlayerColorBySlot}
                        onPropertyClick={onPropertyClick ?? undefined}
                    />
                {/each}
            </div>

            <!-- Center area -->
            <BoardCenter
                {gameState}
                {playerSlotIndex}
                currentTurnSlotIndex={currentTurnSlotIndex}
                {onRollDice}
                {onEndTurn}
                {onJailAction}
                {onBankrupt}
                {diceValues}
                {diceColor}
                {showDice}
                {hasPendingAction}
                {isProcessingDice}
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
                        getSpaceportBannerColor={getSpaceportBannerColor}
                        {getPlayerColorBySlot}
                        onPropertyClick={onPropertyClick ?? undefined}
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
                    getSpaceportBannerColor={getSpaceportBannerColor}
                    {getPlayerColorBySlot}
                    isLastCorner={isCorner(space.position) && index === bottomRow.length - 1}
                    onPropertyClick={onPropertyClick ?? undefined}
                />
            {/each}
        </div>
    </div>
</div>

<style>
    .board-container {
        width: 100%;
        max-width: min(calc(100vh - 1rem), calc(100vw - 1rem), 1600px);
        aspect-ratio: 1 / 1;
        margin: 0;
        padding: 0;
        box-sizing: border-box;
        overflow: visible;
        /* Set base font-size that scales with container size - use smaller of vw/vh to match board scaling */
        font-size: clamp(0.35rem, min(1.2vw, 1.2vh), 0.8rem);
    }

    .board-wrapper {
        display: flex;
        flex-direction: column;
        /*background-color: #1e293b;*/
        border-radius: 0;
        padding: 0.8%;
        --board-gap: 0.3%;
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

<script lang="ts">
    import type { GalactopolyGameStateData, BoardSpace as BoardSpaceType, Player } from '$lib/game/entities/gameTypes';
    import { BOARD_LAYOUT } from '$lib/game/constants/boardLayout';
    import { getPropertyById } from '$lib/game/constants/properties';
    import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';
    import BoardSpace from './BoardSpace.svelte';
    import BoardCenter from './BoardCenter.svelte';
    import { onMount } from 'svelte';

    export let gameState: GalactopolyGameStateData | null = null;
    export let playerSlotIndex: number = 0;
    export let onRollDice: (() => void) | null = null;
    export let onEndTurn: (() => void) | null = null;
    export let isDiceRolling: boolean = false;

    $: board = gameState?.board || BOARD_LAYOUT;
    $: players = gameState?.players || [];
    $: playerPositions = gameState?.playerPositions || {};

    // Track previous positions for animation
    let previousPositions: Record<number, number> = {};
    let animatingPlayers: Set<number> = new Set();
    let diagonalAnimations: Set<number> = new Set();

    // Watch for position changes and trigger animations
    // Create a reactive key from positions to ensure reactivity when positions change
    $: positionsKey = gameState && playerPositions 
        ? players.map(p => `${p.slotIndex}:${playerPositions[p.slotIndex] ?? 10}`).join(',')
        : '';
    
    $: if (gameState && players.length > 0 && positionsKey) {
        players.forEach(player => {
            const currentPos = playerPositions[player.slotIndex] ?? 10;
            const prevPos = previousPositions[player.slotIndex];
            
            if (prevPos !== undefined && prevPos !== currentPos) {
                // Position changed - trigger animation
                animatingPlayers.add(player.slotIndex);
                
                // Check if this is a diagonal move (go to prison from position 30 to 0)
                if (prevPos === 30 && currentPos === 0) {
                    diagonalAnimations.add(player.slotIndex);
                }
                
                // Clear animation after duration (longer for better visibility)
                setTimeout(() => {
                    animatingPlayers.delete(player.slotIndex);
                    diagonalAnimations.delete(player.slotIndex);
                }, 2000);
            }
            
            previousPositions[player.slotIndex] = currentPos;
        });
    }

    // Initialize previous positions
    onMount(() => {
        if (gameState) {
            players.forEach(player => {
                previousPositions[player.slotIndex] = playerPositions[player.slotIndex] ?? 10;
            });
        }
    });

    function isAnimating(slotIndex: number): boolean {
        return animatingPlayers.has(slotIndex);
    }

    function isDiagonalAnimation(slotIndex: number): boolean {
        return diagonalAnimations.has(slotIndex);
    }

    // Dice display state
    $: currentPlayer = gameState ? players.find(p => p.slotIndex === gameState.currentPlayerSlot) : null;
    $: diceColor = currentPlayer?.color || '#60a5fa';
    $: diceValues = gameState?.lastDiceRoll ? [gameState.lastDiceRoll.die1, gameState.lastDiceRoll.die2] : [];
    $: showDice = gameState?.hasRolled && gameState?.lastDiceRoll && diceValues.length > 0;
    

    // Organize board spaces into rows for display
    // Standard Monopoly layout: corners in rows, columns are spaces between corners
    // Bottom row: positions 0-10 (11 spaces, corners at 0 and 10)
    // Right column: positions 11-19 (9 spaces, between corners 10 and 20)
    // Top row: positions 20-30 (11 spaces, corners at 20 and 30)
    // Left column: positions 31-39 (9 spaces, between corners 30 and 0)

    $: topRow = board.filter(s => s.position >= 20 && s.position <= 30).sort((a, b) => a.position - b.position);
    $: rightColumn = board.filter(s => s.position >= 11 && s.position <= 19).sort((a, b) => a.position - b.position);
    $: bottomRow = board.filter(s => s.position >= 0 && s.position <= 10).sort((a, b) => a.position - b.position);
    $: leftColumn = board.filter(s => s.position >= 31 && s.position <= 39).sort((a, b) => b.position - a.position);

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
                    {playerPositions}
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
                        {playerPositions}
                        {isCorner}
                        {isAnimating}
                        {isDiagonalAnimation}
                        {isCurrentPlayer}
                        {getPropertyColor}
                        {getPropertyPrice}
                        {getSpaceTypeColor}
                        getSpaceportBannerColor={getSpaceportBannerColor}
                        {getPlayerColorBySlot}
                    />
                {/each}
            </div>

            <!-- Center area -->
            <BoardCenter
                {gameState}
                {playerSlotIndex}
                {onRollDice}
                {onEndTurn}
                {diceValues}
                {diceColor}
                {showDice}
                isDiceRolling={isDiceRolling}
            />

            <!-- Right column -->
            <div class="board-column right-column">
                {#each rightColumn as space (space.position)}
                    <BoardSpace
                        {space}
                        {players}
                        {playerPositions}
                        {isCorner}
                        {isAnimating}
                        {isDiagonalAnimation}
                        {isCurrentPlayer}
                        {getPropertyColor}
                        {getPropertyPrice}
                        {getSpaceTypeColor}
                        getSpaceportBannerColor={getSpaceportBannerColor}
                        {getPlayerColorBySlot}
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
                    {playerPositions}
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
                />
            {/each}
        </div>
    </div>
</div>

<style>
    .board-container {
        width: 100%;
        max-width: min(calc(100vh - 12rem), calc(100vw - 1rem), 1200px);
        aspect-ratio: 1 / 1;
        margin: 0;
        padding: 0;
        box-sizing: border-box;
    }

    .board-wrapper {
        display: flex;
        flex-direction: column;
        background-color: #1e293b;
        border-radius: 0.5rem;
        padding: 0.4%;
        gap: 0.3%;
        width: 100%;
        height: 100%;
        box-sizing: border-box;
    }

    .board-row {
        display: flex;
        gap: 0.3%;
        width: 100%;
        flex-shrink: 0;
    }

    /* All row spaces should be the same size - calculate based on 11 spaces with gaps */
    .board-row :global(.board-space) {
        width: calc((100% - (10 * 0.3%)) / 11);
        flex-shrink: 0;
    }

    .board-middle {
        display: flex;
        gap: 0.3%;
        flex: 1;
        min-height: 0;
    }

    .board-column {
        display: flex;
        flex-direction: column;
        gap: 0.3%;
        width: calc((100% - (10 * 0.3%)) / 11);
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

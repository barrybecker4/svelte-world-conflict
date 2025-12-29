<script lang="ts">
    import type { GalactopolyGameStateData, BoardSpace, Player } from '$lib/game/entities/gameTypes';
    import { BOARD_LAYOUT } from '$lib/game/constants/boardLayout';
    import { getPropertyById } from '$lib/game/constants/properties';
    import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';
    import { DiceDisplay } from 'shared-ui';
    import TokenIcon from './TokenIcon.svelte';
    import { onMount } from 'svelte';

    export let gameState: GalactopolyGameStateData | null = null;
    export let playerSlotIndex: number = 0;
    export let onRollDice: (() => void) | null = null;
    export let onEndTurn: (() => void) | null = null;

    $: board = gameState?.board || BOARD_LAYOUT;
    $: players = gameState?.players || [];
    $: playerPositions = gameState?.playerPositions || {};

    // Track previous positions for animation
    let previousPositions: Record<number, number> = {};
    let animatingPlayers: Set<number> = new Set();
    let diagonalAnimations: Set<number> = new Set();

    // Watch for position changes and trigger animations
    $: {
        if (gameState) {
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
                    }, 1500);
                }
                
                previousPositions[player.slotIndex] = currentPos;
            });
        }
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

    // Get players at a specific position
    function getPlayersAtPosition(position: number): Player[] {
        if (!gameState) return [];
        return players.filter(player => playerPositions[player.slotIndex] === position);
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
    function getPropertyColor(space: BoardSpace): string | null {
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
    function getPropertyPrice(space: BoardSpace): number | null {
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

    // Get player color
    function getPlayerColor(player: Player): string {
        return player.color || '#6b7280';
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
                <div
                    class="board-space"
                    class:corner={isCorner(space.position)}
                    class:last-corner={isCorner(space.position) && index === topRow.length - 1}
                    class:special={space.type !== 'property' && space.type !== 'spaceport'}
                    class:spaceport={space.type === 'spaceport'}
                    style="--space-color: {getSpaceTypeColor(space.type)}; --property-color: {getPropertyColor(space) || 'transparent'}"
                >
                    {#if space.type === 'property' && getPropertyColor(space)}
                        <div class="property-banner" style="background-color: {getPropertyColor(space)}"></div>
                    {/if}
                    {#if space.type === 'spaceport'}
                        <div class="property-banner" style="background-color: {getSpaceportBannerColor()}"></div>
                    {/if}
                    {#if space.type === 'hyperwarp'}
                        <div class="hyperwarp-arrow">
                            <svg viewBox="0 0 100 100" class="hyperwarp-arrow-svg">
                                <defs>
                                    <filter id="glow-{space.position}">
                                        <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
                                        <feMerge>
                                            <feMergeNode in="coloredBlur"/>
                                            <feMergeNode in="SourceGraphic"/>
                                        </feMerge>
                                    </filter>
                                </defs>
                                <!-- Backwards L: top-right, down right edge, along bottom edge, arrowhead left -->
                                <path d="M 95 5 L 95 95 L 15 95"
                                      stroke="white"
                                      stroke-width="8"
                                      fill="none"
                                      stroke-linecap="round"
                                      stroke-linejoin="round"
                                      filter="url(#glow-{space.position})"/>
                                <!-- Arrowhead pointing left - filled triangle -->
                                <polygon points="15,95 5,85 5,100"
                                         fill="white"
                                         stroke="white"
                                         stroke-width="1"
                                         filter="url(#glow-{space.position})"/>
                            </svg>
                        </div>
                    {/if}
                    {#if space.type === 'lottery'}
                        <div class="lottery-dollar">$</div>
                    {/if}
                    {#if space.type === 'go-to-prison'}
                        <div class="prison-arrow">
                            <svg viewBox="0 0 100 100" class="prison-arrow-svg">
                                <defs>
                                    <filter id="prison-arrow-glow-{space.position}">
                                        <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
                                        <feMerge>
                                            <feMergeNode in="coloredBlur"/>
                                            <feMergeNode in="SourceGraphic"/>
                                        </feMerge>
                                    </filter>
                                </defs>
                                <!-- Arrow pointing diagonally down-left (toward position 0) -->
                                <path d="M 85 25 L 35 70"
                                      stroke="#efd4d4"
                                      stroke-width="6"
                                      fill="none"
                                      stroke-linecap="round"
                                      stroke-linejoin="round"
                                      filter="url(#prison-arrow-glow-{space.position})"/>
                                <!-- Arrowhead pointing down-left -->
                                <polygon points="20,85 30,65 35,80"
                                         fill="#efd4d4"
                                         stroke="#efd4d4"
                                         stroke-width="2"
                                         filter="url(#prison-arrow-glow-{space.position})"/>
                            </svg>
                        </div>
                    {/if}
                    <div class="space-content">
                        <div class="space-name">{space.name}</div>
                        {#if space.type === 'property' && getPropertyPrice(space)}
                            <div class="space-price">${getPropertyPrice(space)}</div>
                        {/if}
                        {#if space.type === 'spaceport' && getPropertyPrice(space)}
                            <div class="space-price">${getPropertyPrice(space)}</div>
                        {/if}
                        {#if getPlayersAtPosition(space.position).length > 0}
                            <div class="players-on-space">
                                {#each getPlayersAtPosition(space.position) as player (player.slotIndex)}
                                    <div 
                                        class="player-token-wrapper"
                                        class:animating={isAnimating(player.slotIndex)}
                                        class:diagonal={isDiagonalAnimation(player.slotIndex)}
                                        class:current-player={isCurrentPlayer(player.slotIndex)}
                                        title={player.name}
                                    >
                                        <TokenIcon token={player.token} slotIndex={player.slotIndex} size={18} />
                                    </div>
                                {/each}
                            </div>
                        {/if}
                    </div>
                    {#if import.meta.env.DEV}
                        <div class="debug-space-number">#{space.position}</div>
                    {/if}
                </div>
            {/each}
        </div>

        <div class="board-middle">
            <!-- Left column -->
            <div class="board-column left-column">
                {#each leftColumn as space (space.position)}
                    <div
                        class="board-space"
                        class:corner={isCorner(space.position)}
                        class:special={space.type !== 'property' && space.type !== 'spaceport'}
                        class:spaceport={space.type === 'spaceport'}
                        style="--space-color: {getSpaceTypeColor(space.type)}; --property-color: {getPropertyColor(space) || 'transparent'}"
                    >
                        {#if space.type === 'property' && getPropertyColor(space)}
                            <div class="property-banner" style="background-color: {getPropertyColor(space)}"></div>
                        {/if}
                    {#if space.type === 'spaceport'}
                        <div class="property-banner" style="background-color: {getSpaceportBannerColor()}"></div>
                    {/if}
                    {#if space.type === 'lottery'}
                        <div class="lottery-dollar">$</div>
                    {/if}
                    <div class="space-content">
                            <div class="space-name">{space.name}</div>
                            {#if space.type === 'property' && getPropertyPrice(space)}
                                <div class="space-price">${getPropertyPrice(space)}</div>
                            {/if}
                            {#if space.type === 'spaceport' && getPropertyPrice(space)}
                                <div class="space-price">${getPropertyPrice(space)}</div>
                            {/if}
                            {#if getPlayersAtPosition(space.position).length > 0}
                                <div class="players-on-space">
                                    {#each getPlayersAtPosition(space.position) as player (player.slotIndex)}
                                        <div
                                            class="player-token-wrapper"
                                            class:animating={isAnimating(player.slotIndex)}
                                            class:diagonal={isDiagonalAnimation(player.slotIndex)}
                                            class:current-player={isCurrentPlayer(player.slotIndex)}
                                            style={isCurrentPlayer(player.slotIndex) ? `--player-color: ${getPlayerColorBySlot(player.slotIndex)}` : ''}
                                            title={player.name}
                                        >
                                            <TokenIcon token={player.token} slotIndex={player.slotIndex} size={18} />
                                        </div>
                                    {/each}
                                </div>
                            {/if}
                        </div>
                        {#if import.meta.env.DEV}
                            <div class="debug-space-number">#{space.position}</div>
                        {/if}
                    </div>
                {/each}
            </div>

            <!-- Center area -->
            <div class="board-center">
                <div class="center-content">
                    <div class="center-title">Galactopoly</div>
                    {#if gameState}
                        <div class="game-info-panel">
                            <div class="game-info-stats">
                                <div class="game-info-item">
                                    <span class="game-info-label">Turn:</span>
                                    <span class="game-info-value">{gameState.turnNumber}</span>
                                </div>
                                <div class="game-info-item">
                                    <span class="game-info-label">Current Player:</span>
                                    <span class="game-info-value">{gameState.players.find(p => p.slotIndex === gameState.currentPlayerSlot)?.name || 'Unknown'}</span>
                                </div>
                                <div class="game-info-item">
                                    <span class="game-info-label">Your Credits:</span>
                                    <span class="game-info-value">{gameState.playerCredits[playerSlotIndex] || 0}</span>
                                </div>
                            </div>

                            {#if showDice}
                                <div class="dice-display-container">
                                    <svg width="80" height="100" viewBox="0 0 80 100" class="dice-svg">
                                        <DiceDisplay dice={diceValues} color={diceColor} offsetX={10} innerOffset={0} />
                                    </svg>
                                    {#if gameState.lastDiceRoll}
                                        <div class="dice-total">
                                            Total: {gameState.lastDiceRoll.total}
                                        </div>
                                    {/if}
                                </div>
                            {/if}

                            <div class="game-info-actions">
                                {#if gameState.currentPlayerSlot === playerSlotIndex && !gameState.hasRolled && onRollDice}
                                    <button class="game-button game-button-primary" onclick={onRollDice}>Roll Dice</button>
                                {/if}

                                {#if gameState.currentPlayerSlot === playerSlotIndex && gameState.hasRolled && onRollDice}
                                    {#if gameState.lastDiceRoll?.isDoubles && gameState.doublesCount > 0 && gameState.doublesCount < 3}
                                        <button class="game-button game-button-primary" onclick={onRollDice}>Roll Again (Doubles!)</button>
                                    {:else if onEndTurn}
                                        <button class="game-button game-button-primary" onclick={onEndTurn}>End Turn</button>
                                    {/if}
                                {/if}
                            </div>
                        </div>
                    {/if}
                </div>
            </div>

            <!-- Right column -->
            <div class="board-column right-column">
                {#each rightColumn as space (space.position)}
                    <div
                        class="board-space"
                        class:corner={isCorner(space.position)}
                        class:special={space.type !== 'property' && space.type !== 'spaceport'}
                        class:spaceport={space.type === 'spaceport'}
                        style="--space-color: {getSpaceTypeColor(space.type)}; --property-color: {getPropertyColor(space) || 'transparent'}"
                    >
                        {#if space.type === 'property' && getPropertyColor(space)}
                            <div class="property-banner" style="background-color: {getPropertyColor(space)}"></div>
                        {/if}
                    {#if space.type === 'spaceport'}
                        <div class="property-banner" style="background-color: {getSpaceportBannerColor()}"></div>
                    {/if}
                    {#if space.type === 'lottery'}
                        <div class="lottery-dollar">$</div>
                    {/if}
                    <div class="space-content">
                            <div class="space-name">{space.name}</div>
                            {#if space.type === 'property' && getPropertyPrice(space)}
                                <div class="space-price">${getPropertyPrice(space)}</div>
                            {/if}
                            {#if space.type === 'spaceport' && getPropertyPrice(space)}
                                <div class="space-price">${getPropertyPrice(space)}</div>
                            {/if}
                            {#if getPlayersAtPosition(space.position).length > 0}
                                <div class="players-on-space">
                                    {#each getPlayersAtPosition(space.position) as player (player.slotIndex)}
                                        <div
                                            class="player-token-wrapper"
                                            class:animating={isAnimating(player.slotIndex)}
                                            class:diagonal={isDiagonalAnimation(player.slotIndex)}
                                            class:current-player={isCurrentPlayer(player.slotIndex)}
                                            style={isCurrentPlayer(player.slotIndex) ? `--player-color: ${getPlayerColorBySlot(player.slotIndex)}` : ''}
                                            title={player.name}
                                        >
                                            <TokenIcon token={player.token} slotIndex={player.slotIndex} size={18} />
                                        </div>
                                    {/each}
                                </div>
                            {/if}
                        </div>
                        {#if import.meta.env.DEV}
                            <div class="debug-space-number">#{space.position}</div>
                        {/if}
                    </div>
                {/each}
            </div>
        </div>

        <!-- Bottom row -->
        <div class="board-row bottom-row">
            {#each bottomRow as space, index (space.position)}
                <div
                    class="board-space"
                    class:corner={isCorner(space.position)}
                    class:last-corner={isCorner(space.position) && index === bottomRow.length - 1}
                    class:special={space.type !== 'property' && space.type !== 'spaceport'}
                    class:spaceport={space.type === 'spaceport'}
                    style="--space-color: {getSpaceTypeColor(space.type)}; --property-color: {getPropertyColor(space) || 'transparent'}"
                >
                    {#if space.type === 'property' && getPropertyColor(space)}
                        <div class="property-banner" style="background-color: {getPropertyColor(space)}"></div>
                    {/if}
                    {#if space.type === 'spaceport'}
                        <div class="property-banner" style="background-color: {getSpaceportBannerColor()}"></div>
                    {/if}
                    {#if space.type === 'hyperwarp'}
                        <div class="hyperwarp-arrow">
                            <svg viewBox="0 0 100 100" class="hyperwarp-arrow-svg">
                                <defs>
                                    <filter id="glow-{space.position}">
                                        <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
                                        <feMerge>
                                            <feMergeNode in="coloredBlur"/>
                                            <feMergeNode in="SourceGraphic"/>
                                        </feMerge>
                                    </filter>
                                </defs>
                                <!-- Backwards L: top-right, down right edge, along bottom edge, arrowhead left -->
                                <path d="M 95 5 L 95 85 L 15 85"
                                      stroke="white"
                                      stroke-width="6"
                                      fill="none"
                                      stroke-linecap="round"
                                      stroke-linejoin="round"
                                      filter="url(#glow-{space.position})"/>
                                <!-- Arrowhead pointing left - filled triangle -->
                                <polygon points="5,85 55,70 55,100"
                                         fill="white"
                                         stroke="white"
                                         stroke-width="2"
                                         filter="url(#glow-{space.position})"/>
                            </svg>
                        </div>
                    {/if}
                    {#if space.type === 'lottery'}
                        <div class="lottery-dollar">$</div>
                    {/if}
                    {#if space.type === 'interstellar-prison' && space.position === 0}
                        <div class="prison-astronaut">
                            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" class="prison-icon">
                                <!-- Astronaut (behind bars) -->
                                <circle cx="12" cy="8" r="4" fill="#FFD700" stroke="#B8860B" stroke-width="1.5"/>
                                <path d="M6 20C6 16 8.5 13 12 13C15.5 13 18 16 18 20" fill="#FFD700" stroke="#B8860B" stroke-width="1.5"/>
                                <circle cx="10" cy="7" r="1" fill="#B8860B"/>
                                <circle cx="14" cy="7" r="1" fill="#B8860B"/>
                                <!-- Jail bars (in front) -->
                                <line x1="3" y1="4" x2="3" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round"/>
                                <line x1="7" y1="4" x2="7" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round"/>
                                <line x1="11" y1="4" x2="11" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round"/>
                                <line x1="15" y1="4" x2="15" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round"/>
                                <line x1="19" y1="4" x2="19" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round"/>
                                <line x1="2" y1="4" x2="22" y2="4" stroke="#666" stroke-width="1.2" stroke-linecap="round"/>
                                <line x1="2" y1="20" x2="22" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round"/>
                            </svg>
                        </div>
                    {/if}
                    <div class="space-content">
                        <div class="space-name">{space.name}</div>
                        {#if space.type === 'property' && getPropertyPrice(space)}
                            <div class="space-price">${getPropertyPrice(space)}</div>
                        {/if}
                        {#if space.type === 'spaceport' && getPropertyPrice(space)}
                            <div class="space-price">${getPropertyPrice(space)}</div>
                        {/if}
                        {#if getPlayersAtPosition(space.position).length > 0}
                            <div class="players-on-space">
                                {#each getPlayersAtPosition(space.position) as player (player.slotIndex)}
                                    <div 
                                        class="player-token-wrapper"
                                        class:animating={isAnimating(player.slotIndex)}
                                        class:diagonal={isDiagonalAnimation(player.slotIndex)}
                                        class:current-player={isCurrentPlayer(player.slotIndex)}
                                        title={player.name}
                                    >
                                        <TokenIcon token={player.token} slotIndex={player.slotIndex} size={18} />
                                    </div>
                                {/each}
                            </div>
                        {/if}
                    </div>
                    {#if import.meta.env.DEV}
                        <div class="debug-space-number">#{space.position}</div>
                    {/if}
                </div>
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
    .board-row .board-space {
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


    .board-center {
        flex: 1;
        display: flex;
        align-items: flex-start;
        justify-content: center;
        background:
            radial-gradient(circle at 20% 30%, rgba(139, 92, 246, 0.3) 0%, transparent 50%),
            radial-gradient(circle at 80% 70%, rgba(59, 130, 246, 0.3) 0%, transparent 50%),
            radial-gradient(circle at 50% 50%, rgba(168, 85, 247, 0.2) 0%, transparent 70%),
            linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #0f172a 100%);
        border-radius: 0.25rem;
        min-height: 0;
        position: relative;
        overflow: hidden;
        padding: 2.5rem 2rem;
    }

    .board-center::before {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background-image:
            radial-gradient(2px 2px at 15% 25%, rgba(255, 255, 255, 0.9), transparent),
            radial-gradient(1.5px 1.5px at 25% 45%, rgba(255, 255, 255, 0.7), transparent),
            radial-gradient(2px 2px at 35% 15%, rgba(255, 255, 255, 0.8), transparent),
            radial-gradient(1px 1px at 45% 60%, rgba(255, 255, 255, 0.6), transparent),
            radial-gradient(2px 2px at 55% 35%, rgba(255, 255, 255, 0.9), transparent),
            radial-gradient(1.5px 1.5px at 65% 75%, rgba(255, 255, 255, 0.7), transparent),
            radial-gradient(2px 2px at 75% 20%, rgba(255, 255, 255, 0.8), transparent),
            radial-gradient(1px 1px at 85% 55%, rgba(255, 255, 255, 0.6), transparent),
            radial-gradient(2px 2px at 20% 80%, rgba(255, 255, 255, 0.7), transparent),
            radial-gradient(1.5px 1.5px at 40% 90%, rgba(255, 255, 255, 0.5), transparent),
            radial-gradient(2px 2px at 60% 85%, rgba(255, 255, 255, 0.8), transparent),
            radial-gradient(1px 1px at 80% 70%, rgba(255, 255, 255, 0.6), transparent),
            radial-gradient(1.5px 1.5px at 10% 50%, rgba(255, 255, 255, 0.5), transparent),
            radial-gradient(2px 2px at 90% 40%, rgba(255, 255, 255, 0.7), transparent),
            radial-gradient(1px 1px at 30% 10%, rgba(255, 255, 255, 0.4), transparent),
            radial-gradient(1.5px 1.5px at 70% 95%, rgba(255, 255, 255, 0.6), transparent),
            radial-gradient(2px 2px at 50% 5%, rgba(255, 255, 255, 0.8), transparent),
            radial-gradient(1px 1px at 95% 15%, rgba(255, 255, 255, 0.5), transparent);
        background-size: 100% 100%;
        opacity: 0.7;
        animation: twinkle 8s ease-in-out infinite;
    }

    @keyframes twinkle {
        0%, 100% {
            opacity: 0.6;
            transform: scale(1);
        }
        50% {
            opacity: 0.8;
            transform: scale(1.1);
        }
    }

    .board-space {
        background-color: #f1f5f9;
        border: 1px solid #cbd5e1;
        padding: 0;
        display: flex;
        flex-direction: column;
        position: relative;
        font-size: clamp(0.5rem, 1vw, 0.75rem);
        border-radius: 0.25rem;
        overflow: hidden;
        box-sizing: border-box;
    }

    /* All spaces are square with the same size */
    .board-space {
        aspect-ratio: 1 / 1;
    }

    /* Column spaces take full width of column */
    .board-column .board-space {
        width: 100%;
    }

    .board-space.special {
        background-color: var(--space-color);
        color: white;
    }

    /* Spaceport spaces should not be colored, only have banner */
    .board-space.spaceport {
        background-color: #f1f5f9 !important;
        color: #1e293b !important;
    }

    .board-space.spaceport .space-content {
        color: #1e293b !important;
    }

    .board-space.spaceport .space-name {
        color: #1e293b !important;
    }

    .board-space.spaceport .space-price {
        color: #1e293b !important;
    }

    /* Override special class for spaceports */
    .board-space.spaceport.special {
        background-color: #f1f5f9 !important;
        color: #1e293b !important;
    }

    /* Property banner at top */
    .property-banner {
        height: 20%;
        width: 100%;
        flex-shrink: 0;
    }

    .space-content {
        flex: 1;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: clamp(0.25rem, 0.5vw, 0.5rem);
        color: #1e293b;
        min-height: 0;
    }

    .board-space.special .space-content {
        color: white;
    }

    .space-name {
        font-weight: 600;
        line-height: 1.2;
        word-break: break-word;
        font-size: clamp(0.5rem, 0.9vw, 0.7rem);
        color: #1e293b;
    }

    .board-space.special .space-name {
        color: white;
    }

    .space-price {
        font-size: clamp(0.45rem, 0.8vw, 0.65rem);
        font-weight: 500;
        color: #1e293b;
        margin-top: 0.25rem;
    }

    .board-space.special .space-price {
        color: white;
    }

    .hyperwarp-arrow {
        position: absolute;
        top: 5%;
        left: 50%;
        transform: translateX(-50%);
        width: clamp(2rem, 4vw, 4rem);
        height: clamp(2rem, 4vw, 4rem);
        z-index: 10;
        animation: pulse-arrow 2s ease-in-out infinite;
        pointer-events: none;
    }

    .hyperwarp-arrow-svg {
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 0 10px rgba(74, 222, 128, 1))
                drop-shadow(0 0 20px rgba(74, 222, 128, 0.8))
                drop-shadow(0 0 30px rgba(74, 222, 128, 0.6));
    }

    @keyframes pulse-arrow {
        0%, 100% {
            transform: translateX(-50%) scale(1);
            opacity: 1;
        }
        50% {
            transform: translateX(-50%) scale(1.2);
            opacity: 0.8;
        }
    }

    .lottery-dollar {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -45%);
        font-size: clamp(2rem, 5vw, 5rem);
        color: #12e55e;
        font-weight: bold;
        text-shadow: 0 2px 8px rgba(4, 197, 24, 0.9);
        z-index: 10;
    }

    .prison-arrow {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -40%);
        width: clamp(3rem, 5vw, 5rem);
        height: clamp(3rem, 5vw, 5rem);
        z-index: 10;
        pointer-events: none;
    }

    .prison-arrow-svg {
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 0 4px rgba(39, 68, 68, 0.8))
                drop-shadow(0 0 2px rgba(39, 68, 68, 0.6));
    }

    .prison-astronaut {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, calc(-50% + 5px));
        z-index: 10;
        width: 50%;
        height: 50%;
        max-width: 56px;
        max-height: 56px;
        pointer-events: none;
    }

    .prison-icon {
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.5));
    }

    .players-on-space {
        display: flex;
        gap: 2px;
        flex-wrap: wrap;
        margin-top: 0.25rem;
    }

    .player-token-wrapper {
        display: flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.6s ease-out, opacity 0.3s ease;
        position: relative;
    }

    .player-token-wrapper.animating {
        animation: pieceMove 1.5s ease-out;
        z-index: 100;
    }

    .player-token-wrapper.diagonal {
        animation: pieceMoveDiagonal 1s ease-in-out;
    }

    .player-token-wrapper.current-player {
        animation: pulseGlow 2s ease-in-out infinite;
        z-index: 50;
    }

    @keyframes pieceMove {
        0% {
            opacity: 0.5;
            transform: scale(0.8) translateY(-8px);
        }
        25% {
            opacity: 1;
            transform: scale(1.3) translateY(-12px);
        }
        50% {
            transform: scale(1.4) translateY(-10px);
        }
        75% {
            transform: scale(1.2) translateY(-5px);
        }
        100% {
            opacity: 1;
            transform: scale(1) translateY(0);
        }
    }

    @keyframes pieceMoveDiagonal {
        0% {
            transform: scale(1) rotate(0deg);
        }
        50% {
            transform: scale(1.3) rotate(180deg);
        }
        100% {
            transform: scale(1) rotate(360deg);
        }
    }

    @keyframes pulseGlow {
        0%, 100% {
            filter: drop-shadow(0 0 6px currentColor) drop-shadow(0 0 12px currentColor);
            transform: scale(1);
        }
        50% {
            filter: drop-shadow(0 0 12px currentColor) drop-shadow(0 0 20px currentColor) drop-shadow(0 0 30px currentColor);
            transform: scale(1.15);
        }
    }
    
    /* Apply player color to glow effect */
    .player-token-wrapper.current-player {
        color: var(--player-color, currentColor);
    }

    .center-content {
        text-align: center;
        color: #cbd5e1;
        position: relative;
        z-index: 1;
        text-shadow: 0 0 20px rgba(139, 92, 246, 0.5), 0 0 40px rgba(59, 130, 246, 0.3);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2.5rem;
        width: 100%;
        padding: 0 2rem;
    }

    .game-info-panel {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        background-color: rgba(15, 23, 42, 0.7);
        backdrop-filter: blur(8px);
        border: 1px solid rgba(203, 213, 225, 0.2);
        border-radius: 0.5rem;
        padding: 1.5rem;
        width: 100%;
        max-width: 90%;
    }

    .game-info-stats {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        width: 100%;
    }

    .game-info-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: clamp(0.65rem, 1.2vw, 0.9rem);
        color: #cbd5e1;
    }

    .game-info-label {
        font-weight: 600;
        color: #94a3b8;
    }

    .game-info-value {
        font-weight: 500;
        color: #e2e8f0;
    }

    .dice-display-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
        padding: 0.75rem 0;
        width: 100%;
    }

    .dice-svg {
        display: block;
    }

    .dice-total {
        font-size: clamp(0.75rem, 1.2vw, 0.9rem);
        font-weight: 600;
        color: #e2e8f0;
    }

    .game-info-actions {
        display: flex;
        justify-content: center;
        gap: 0.5rem;
        width: 100%;
    }

    .center-title {
        font-size: clamp(2.5rem, 4vw, 5rem);
        font-weight: bold;
        background: linear-gradient(135deg, #a78bfa 0%, #60a5fa 50%, #a78bfa 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
        background-size: 200% 200%;
        animation: gradient-shift 3s ease infinite;
    }

    @keyframes gradient-shift {
        0%, 100% {
            background-position: 0% 50%;
        }
        50% {
            background-position: 100% 50%;
        }
    }

    .game-button {
        padding: 0.5rem 1rem;
        border-radius: 0.375rem;
        font-weight: 600;
        font-size: clamp(0.7rem, 1.1vw, 0.85rem);
        cursor: pointer;
        border: none;
        transition: all 0.2s;
        text-shadow: none;
    }

    .game-button-primary {
        background-color: #2563eb;
        color: white;
    }

    .game-button-primary:hover {
        background-color: #1d4ed8;
        transform: translateY(-1px);
        box-shadow: 0 4px 8px rgba(37, 99, 235, 0.4);
    }

    .game-button-primary:active {
        transform: translateY(0);
    }

    .debug-space-number {
        position: absolute;
        bottom: 2px;
        right: 2px;
        font-size: 8px;
        color: rgba(0, 0, 0, 0.6);
        padding: 1px 3px;
        border-radius: 2px;
        font-family: monospace;
        font-weight: bold;
        pointer-events: none;
        user-select: none;
        z-index: 10;
    }

</style>


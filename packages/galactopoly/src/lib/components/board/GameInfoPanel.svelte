<script lang="ts">
    import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
    import { DiceDisplay, FloatingTextMessage } from 'shared-ui';
    import TokenIcon from './TokenIcon.svelte';
    import { formatCredits } from '$lib/formatUtils';
    import { movementAnimations } from '$lib/client/stores/movementAnimationStore';
    import { get } from 'svelte/store';
    import PlayerEventLog from '../ui/PlayerEventLog.svelte';
    import BankruptcyIcon from './icons/BankruptcyIcon.svg?raw';
    import BankruptcyConfirmModal from '../modals/BankruptcyConfirmModal.svelte';
    import { goto } from '$app/navigation';
    import { tick } from 'svelte';

    interface Props {
        gameState: GalactopolyGameStateData;
        playerSlotIndex: number;
        /** Which player should be considered "taking their turn" for UI purposes (can be overridden during animations). */
        currentTurnSlotIndex: number;
        onRollDice: (() => void) | null;
        onEndTurn: (() => void) | null;
        onJailAction: ((action: 'pay' | 'use-card' | 'roll-doubles') => void) | null;
        onBankrupt: (() => void) | null;
        diceValues: number[];
        diceColor: string;
        showDice: boolean;
        hasPendingAction?: boolean;
        isProcessingDice?: boolean;
    }

    let { gameState, playerSlotIndex, currentTurnSlotIndex, onRollDice, onEndTurn, onJailAction, onBankrupt, diceValues, diceColor, showDice, hasPendingAction = false, isProcessingDice = false }: Props = $props();

    // Subscribe to movement animations store for reactivity
    let animationsStore = $state(get(movementAnimations));

    $effect(() => {
        const unsubscribe = movementAnimations.subscribe(value => {
            animationsStore = value;
        });
        return unsubscribe;
    });

    // Check if player can end turn based on game rules
    const canEndTurn = $derived.by(() => {
        // Must be the player's turn
        if (currentTurnSlotIndex !== playerSlotIndex) {
            return false;
        }

        // Must have rolled
        if (!gameState.hasRolled) {
            return false;
        }

        // If player is in jail and has rolled, they can end turn
        // (This handles the case where they went to jail from triple doubles)
        if (isPlayerInJail) {
            return true;
        }

        // If rolled doubles, can roll again (unless 3 doubles = jail)
        // Compute isDoubles from dice values if not available
        const lastRoll = gameState.lastDiceRoll;
        const isDoubles = lastRoll ? (lastRoll.die1 === lastRoll.die2) : false;
        if (isDoubles && gameState.doublesCount < 3) {
            return false; // Can roll again
        }

        return true;
    });

    // Check if player is currently animating (dice roll or movement)
    const isPlayerCurrentlyAnimating = $derived.by(() => {
        const animations = animationsStore;
        for (const anim of animations.values()) {
            if (anim.replay.playerSlotIndex === playerSlotIndex && anim.phase !== 'done') {
                return true;
            }
        }
        return false;
    });

    // End Turn button should be disabled if:
    // - There are pending actions
    // - Dice is being processed (rolled but landing action not yet handled)
    // - Player is currently animating
    // - Turn cannot be ended based on game rules
    const isEndTurnDisabled = $derived(
        hasPendingAction ||
        isProcessingDice ||
        isPlayerCurrentlyAnimating ||
        !canEndTurn
    );

    // Check if current player is in jail
    const isPlayerInJail = $derived.by(() => {
        if (currentTurnSlotIndex !== playerSlotIndex) return false;
        return playerSlotIndex in (gameState.playersInJail || {});
    });

    // Get jail status for current player
    const jailStatus = $derived.by(() => {
        if (!isPlayerInJail) return null;
        return gameState.playersInJail?.[playerSlotIndex] || null;
    });

    // Check if player has "Get Out of Jail Free" card
    const hasGetOutOfJailCard = $derived.by(() => {
        if (currentTurnSlotIndex !== playerSlotIndex) return false;
        return (gameState.getOutOfJailCards?.[playerSlotIndex] || 0) > 0;
    });

    // Check if player can afford jail fine
    const canAffordJailFine = $derived.by(() => {
        if (currentTurnSlotIndex !== playerSlotIndex) return false;
        const playerCredits = gameState.playerCredits?.[playerSlotIndex] || 0;
        return playerCredits >= 50; // JAIL_FINE constant
    });

    // Check if current player is eliminated
    const isCurrentPlayerEliminated = $derived(
        (gameState.eliminatedPlayers || []).includes(playerSlotIndex)
    );

    // Extract SVG content from imported SVG string
    function extractSvgContent(svgString: string): string {
        const match = svgString.match(/<svg[^>]*>(.*?)<\/svg>/s);
        return match ? match[1] : svgString;
    }

    const bankruptcyIconContent = $derived(extractSvgContent(BankruptcyIcon));

    // Bankruptcy confirmation modal state
    let showBankruptcyModal = $state(false);

    // Credit change tracking for floating text animations
    interface FloatingTextAnimation {
        id: string;
        slotIndex: number;
        amount: number;
        x: number;
        y: number;
    }

    // Track previous credit values to detect changes
    let previousCredits = $state<Record<number, number>>({});

    // Track active floating text animations
    let floatingTexts = $state<FloatingTextAnimation[]>([]);

    // Map to store refs to credit display elements
    // Use a Map to store refs keyed by slot index
    let creditElementRefs = $state(new Map<number, HTMLDivElement>());

    // Action function to set ref for a player slot
    function setCreditRef(element: HTMLDivElement, slotIndex: number) {
        creditElementRefs.set(slotIndex, element);
        return {
            destroy() {
                creditElementRefs.delete(slotIndex);
            }
        };
    }

    // Track if this is the initial load (don't show animations on initial load)
    let isInitialLoad = $state(true);

    // Watch for credit changes and trigger animations
    $effect(() => {
        // Access reactive dependencies at the top level to ensure tracking
        const currentPlayerCredits = gameState?.playerCredits;
        const players = gameState?.players;

        // Skip on initial load
        if (isInitialLoad) {
            // Initialize previous credits without triggering animations
            if (currentPlayerCredits) {
                const initialCredits: Record<number, number> = {};
                for (const player of players || []) {
                    initialCredits[player.slotIndex] = currentPlayerCredits[player.slotIndex] || 0;
                }
                previousCredits = initialCredits;
                console.log('[GameInfoPanel] Initial credits:', initialCredits);
            }
            isInitialLoad = false;
            return;
        }

        console.log('[GameInfoPanel] Effect triggered, checking credits...');

        // Detect credit changes and trigger animations (synchronously for reactivity)
        if (currentPlayerCredits && players) {
            // Use tick() and schedule animation creation, but do comparison synchronously
            for (const player of players) {
                const slotIndex = player.slotIndex;
                const currentCredits = currentPlayerCredits[slotIndex] || 0;
                const previousCredit = previousCredits[slotIndex] ?? currentCredits;

                // Only trigger animation if credits changed
                if (currentCredits !== previousCredit) {
                    const difference = currentCredits - previousCredit;

                    // Only show animation if difference is non-zero
                    if (difference !== 0) {
                        console.log(`[GameInfoPanel] Credit change detected for slot ${slotIndex}: ${previousCredit} -> ${currentCredits} (${difference > 0 ? '+' : ''}${difference})`);

                        // Schedule the animation creation after DOM update
                        tick().then(() => {
                            // Get the credit element for positioning
                            let x = 0;
                            let y = 0;
                            let foundElement = false;

                            const creditElement = creditElementRefs.get(slotIndex);

                            if (creditElement) {
                                const rect = creditElement.getBoundingClientRect();
                                // Position to the right of the credits display
                                // FloatingTextMessage uses transform: translate(-50%, -50%) which centers on x,y
                                // So if we want the text to start at rect.right + padding, we need to position
                                // the center at rect.right + padding + (estimated_text_width / 2)
                                // For text like "-80" (~40-50px) or "+200" (~60-70px), estimate ~60px width
                                // Position center at rect.right + 20 + 30 = rect.right + 50
                                // But to be safe and ensure no overlap, use rect.right + 80
                                x = rect.right + 40;
                                // Center vertically with the credits text
                                y = rect.top + rect.height / 2;
                                foundElement = true;
                            } else {
                                // Fallback: try to find element by querying DOM
                                // This handles cases where refs aren't set yet
                                const playerRow = document.querySelector(`[data-player-slot="${slotIndex}"]`);
                                if (playerRow) {
                                    const creditsDiv = playerRow.querySelector('.player-row-credits') as HTMLElement;
                                    if (creditsDiv) {
                                        const rect = creditsDiv.getBoundingClientRect();
                                        x = rect.right + 40;
                                        y = rect.top + rect.height / 2;
                                        foundElement = true;
                                    }
                                }
                            }

                            // Only create animation if we found a position
                            if (foundElement && x > 0 && y > 0) {
                                // Create new floating text animation
                                const animationId = `credit-${slotIndex}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
                                const newAnimation: FloatingTextAnimation = {
                                    id: animationId,
                                    slotIndex,
                                    amount: difference,
                                    x,
                                    y
                                };

                                floatingTexts = [...floatingTexts, newAnimation];

                                // Remove animation after it completes
                                setTimeout(() => {
                                    floatingTexts = floatingTexts.filter(ft => ft.id !== animationId);
                                }, 5000);
                            } else {
                                console.warn(`[GameInfoPanel] Could not find element or position for slot ${slotIndex}, x=${x}, y=${y}, foundElement=${foundElement}`);
                            }
                        });
                    }

                    // Update previous credits
                    previousCredits[slotIndex] = currentCredits;
                }
            }
        }
    });

    function handleBankruptcyClick() {
        showBankruptcyModal = true;
    }

    function handleBankruptcyConfirm() {
        showBankruptcyModal = false;
        onBankrupt?.();
    }

    function handleBankruptcyCancel() {
        showBankruptcyModal = false;
    }

    function handleLeave() {
        goto('/');
    }
</script>

<div class="game-info-panel">
    <div class="game-info-content">
        <div class="game-info-stats">
            <div class="players-list">
                {#each gameState.players as player}
                    {@const isCurrentPlayer = player.slotIndex === currentTurnSlotIndex}
                    {@const playerCredits = gameState.playerCredits[player.slotIndex] || 0}
                    {@const isEliminated = (gameState.eliminatedPlayers || []).includes(player.slotIndex)}
                    <div class="player-row" class:current-player={isCurrentPlayer} class:eliminated={isEliminated} data-player-slot={player.slotIndex}>
                        <div class="player-row-name">
                            <TokenIcon token={player.token} slotIndex={player.slotIndex} size="clamp(0.7rem, 1.4vw, 2rem)" />
                            <span>{player.name}</span>
                        </div>
                        <div
                            class="player-row-credits"
                            use:setCreditRef={player.slotIndex}
                        >
                            {formatCredits(playerCredits)}
                        </div>
                    </div>
                {/each}
            </div>
        </div>

        <div class="game-info-right">
            {#if showDice}
                <div class="dice-display-container">
                    <svg viewBox="0 0 60 50" class="dice-svg" aria-label="Dice roll">
                        <DiceDisplay
                            dice={diceValues.length >= 2 ? diceValues : [1, 1]}
                            color={diceColor}
                            offsetX={6}
                            innerOffset={0}
                        />
                    </svg>
                </div>
            {/if}

            <div class="game-info-actions">
                {#if isPlayerInJail && currentTurnSlotIndex === playerSlotIndex && !gameState.hasRolled && onJailAction}
                    <!-- Jail action buttons -->
                    <div class="jail-actions">
                        <button
                            class="game-button game-button-primary"
                            onclick={() => onJailAction?.('roll-doubles')}
                            disabled={isProcessingDice || hasPendingAction}
                        >
                            Roll Doubles
                        </button>
                        {#if jailStatus?.canPay && canAffordJailFine}
                            <button
                                class="game-button game-button-primary"
                                onclick={() => onJailAction?.('pay')}
                                disabled={isProcessingDice || hasPendingAction}
                            >
                                Pay $50 to Get Out
                            </button>
                        {/if}
                        {#if hasGetOutOfJailCard}
                            <button
                                class="game-button game-button-primary"
                                onclick={() => onJailAction?.('use-card')}
                                disabled={isProcessingDice || hasPendingAction}
                            >
                                Use Get Out of Jail Card
                            </button>
                        {/if}
                    </div>
                {:else if currentTurnSlotIndex === playerSlotIndex && !gameState.hasRolled && onRollDice && !isPlayerInJail}
                    <!-- Normal roll dice button -->
                    {#if gameState.lastDiceRoll?.isDoubles && gameState.doublesCount > 0 && gameState.doublesCount < 3 && !isPlayerInJail}
                        <button class="game-button game-button-primary" onclick={onRollDice}>You had double {gameState.lastDiceRoll.die1}'s, Roll again</button>
                    {:else}
                        <button class="game-button game-button-primary" onclick={onRollDice}>Roll Dice</button>
                    {/if}
                {/if}

                {#if isCurrentPlayerEliminated && currentTurnSlotIndex === playerSlotIndex && gameState.hasRolled}
                    <!-- Show Leave button for eliminated players -->
                    <button
                        class="game-button game-button-primary"
                        onclick={handleLeave}
                    >
                        Leave
                    </button>
                {:else if currentTurnSlotIndex === playerSlotIndex && gameState.hasRolled && onEndTurn}
                    <button
                        class="game-button game-button-primary"
                        class:disabled={isEndTurnDisabled}
                        disabled={isEndTurnDisabled}
                        onclick={onEndTurn}
                    >
                        End Turn
                    </button>
                {/if}
            </div>

            <!-- Bankruptcy button - always visible for current player, positioned in lower right -->
            {#if currentTurnSlotIndex === playerSlotIndex && onBankrupt && !isCurrentPlayerEliminated}
                <button
                    class="game-button game-button-bankrupt"
                    title="Click this when you have no more money and assets, or if you just want to quit"
                    onclick={handleBankruptcyClick}
                    disabled={hasPendingAction || isProcessingDice}
                >
                    <svg class="bankruptcy-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
                        {@html bankruptcyIconContent}
                    </svg>
                </button>
            {/if}
        </div>
    </div>
    {#if gameState}
        <PlayerEventLog {gameState} />
    {/if}
</div>

{#if onBankrupt}
    <BankruptcyConfirmModal
        isOpen={showBankruptcyModal}
        onConfirm={handleBankruptcyConfirm}
        onCancel={handleBankruptcyCancel}
    />
{/if}

<!-- Floating text animations for credit adjustments -->
<!-- Debug: floatingTexts.length = {floatingTexts.length} -->
{#each floatingTexts as floatingText (floatingText.id)}
    <FloatingTextMessage
        x={floatingText.x}
        y={floatingText.y}
        text={floatingText.amount > 0 ? `+${floatingText.amount}` : `${floatingText.amount}`}
        color={floatingText.amount > 0 ? '#22c55e' : '#ef4444'}
        duration={2500}
    />
{/each}

<style>
    .game-info-panel {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        background-color: rgba(15, 23, 42, 0.7);
        backdrop-filter: blur(8px);
        border: clamp(0.5px, 0.2vmin, 1px) solid rgba(203, 213, 225, 0.2);
        border-radius: clamp(0.25rem, 0.8vmin, 0.5rem);
        padding: clamp(0.2rem, 1.8vw, 4rem);
        width: 100%;
        max-width: 90%;
    }

    .game-info-content {
        display: flex;
        flex-direction: row;
        align-items: center;
        gap: 1.5rem;
        width: 100%;
        justify-content: space-between;
    }

    .game-info-stats {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        flex: 1;
    }

    .players-list {
        display: flex;
        flex-direction: column;
        gap: clamp(0rem, 0.6vmin, 2rem);
    }

    .player-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 0.1rem 0.4rem;
        border-radius: 0.375rem;
        font-size: clamp(0.75rem, 1.3vmin, 1.2rem);
        transition: all 0.2s;
        background-color: rgba(30, 41, 59, 0.3);
    }

    .player-row.current-player {
        background-color: rgba(37, 99, 235, 0.3);
        border: 1px solid rgba(37, 99, 235, 0.5);
        box-shadow: 0 0 8px rgba(37, 99, 235, 0.3);
    }

    .player-row-name {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        color: #e2e8f0;
        font-weight: 500;
    }

    .player-row.current-player .player-row-name {
        font-weight: 600;
        color: #ffffff;
    }

    .player-row-credits {
        color: #cbd5e1;
        font-weight: 500;
    }

    .player-row.current-player .player-row-credits {
        color: #ffffff;
        font-weight: 600;
    }

    .player-row.eliminated {
        opacity: 0.5;
    }

    .player-row.eliminated .player-row-name,
    .player-row.eliminated .player-row-credits {
        text-decoration: line-through;
    }

    .game-info-right {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.1rem;
        flex: 1;
        position: relative;
    }

    .dice-display-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.1rem;
        padding: 0 0;
    }

    .dice-svg {
        display: block;
        width: clamp(40px, 8vw, 120px);
        height: auto;
    }

    .game-info-actions {
        display: flex;
        justify-content: center;
        gap: 0.1rem;
        flex-wrap: wrap;
    }

    .jail-actions {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        width: 100%;
        align-items: center;
    }

    .game-button {
        padding: 0.4rem 0.6rem;
        border-radius: 0.375rem;
        font-weight: 600;
        font-size: clamp(0.6rem, 1.1vmin, 0.9rem);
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

    .game-button-primary:disabled,
    .game-button-primary.disabled {
        background-color: #475569;
        color: #94a3b8;
        cursor: not-allowed;
        opacity: 0.6;
    }

    .game-button-primary:disabled:hover,
    .game-button-primary.disabled:hover {
        background-color: #475569;
        transform: none;
        box-shadow: none;
    }

    .game-button-bankrupt {
        position: absolute;
        bottom: clamp(0.1rem, 0.4vw, 0.2rem);
        right: clamp(0.1rem, 0.4vw, 0.2rem);
        padding: clamp(0.1rem, 0.4vw, 0.2rem);
        border-radius: clamp(0.25rem, 0.8vmin, 0.375rem);
        background-color: #dc2626;
        color: white;
        border: none;
        cursor: pointer;
        transition: all 0.2s;
        display: flex;
        align-items: center;
        justify-content: center;
        width: clamp(0.6rem, 3vw, 2rem);
        height: clamp(0.6rem, 3vw, 2rem);
        min-width: 0.6rem;
        min-height: 0.6rem;
    }

    .game-button-bankrupt:hover {
        background-color: #b91c1c;
        transform: translateY(-1px);
        box-shadow: 0 4px 8px rgba(220, 38, 38, 0.4);
    }

    .game-button-bankrupt:active {
        transform: translateY(0);
    }

    .game-button-bankrupt:disabled {
        background-color: #475569;
        color: #94a3b8;
        cursor: not-allowed;
        opacity: 0.6;
    }

    .game-button-bankrupt:disabled:hover {
        background-color: #475569;
        transform: none;
        box-shadow: none;
    }

    .bankruptcy-icon {
        width: 100%;
        height: 100%;
        stroke: currentColor;
        fill: none;
        display: block;
    }

</style>


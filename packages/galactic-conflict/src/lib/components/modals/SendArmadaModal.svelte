<script lang="ts">
    import { createEventDispatcher, onMount } from 'svelte';
    import type { Planet, Player } from '#lib/game/entities/gameTypes.js';
    import { calculateTravelTime } from '#lib/game/entities/Armada.js';
    import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import ShipCountSelector from './send-armada/ShipCountSelector.svelte';

    export let sourcePlanet: Planet;
    export let planets: Planet[];
    export let players: Player[];
    export let currentPlayerId: number | null = null;
    export let armadaSpeed: number = GALACTIC_CONSTANTS.DEFAULT_ARMADA_SPEED;
    export let preselectedDestination: Planet | null = null;

    const dispatch = createEventDispatcher();

    let shipCount = 1;
    let selectedDestinationId: number | null = preselectedDestination?.id ?? null;
    let initialShips: number | null = null;
    let isSending = false;
    let hasInitialized = false;

    // Track initial ships on mount to detect if all ships were sent
    onMount(() => {
        const planet = planets.find(p => p.id === sourcePlanet.id);
        initialShips = planet?.ships ?? sourcePlanet.ships;
    });

    // Use fresh planet data from the planets array
    $: currentSourcePlanet = planets.find(p => p.id === sourcePlanet.id) ?? sourcePlanet;
    $: maxShips = currentSourcePlanet.ships;
    $: stillOwned = currentSourcePlanet.ownerId === currentPlayerId;
    $: selectedDestination = planets.find(p => p.id === selectedDestinationId);

    // Initialize shipCount to maxShips on first render
    $: if (!hasInitialized && maxShips > 0) {
        shipCount = maxShips;
        hasInitialized = true;
    }

    // Get player colors for the source and destination planets
    $: sourcePlayer = players.find(p => p.slotIndex === currentSourcePlanet.ownerId);
    $: destinationPlayer = selectedDestination ? players.find(p => p.slotIndex === selectedDestination.ownerId) : null;

    // Auto-close if all ships were sent (ships went from >0 to 0 while still owned)
    $: if (initialShips !== null && initialShips > 0 && maxShips === 0 && stillOwned) {
        // Small delay to let the send complete, then auto-close
        setTimeout(() => dispatch('close'), 100);
    }

    // For slider min/max - ensure min <= max to avoid invalid range that breaks the browser
    $: sliderMax = Math.max(1, maxShips);
    $: sliderMin = maxShips > 0 ? 1 : 0;

    // Clamp shipCount if maxShips changes
    $: if (maxShips <= 0) {
        shipCount = 0;
    } else if (shipCount > maxShips) {
        shipCount = maxShips;
    } else if (shipCount < 1) {
        shipCount = 1;
    }

    $: travelTimeMs = selectedDestination
        ? calculateTravelTime(currentSourcePlanet, selectedDestination, armadaSpeed)
        : 0;
    $: travelTimeSeconds = Math.round(travelTimeMs / 1000);

    function handleSend() {
        if (isSending) return; // Prevent multiple clicks
        if (selectedDestinationId !== null && shipCount > 0 && shipCount <= maxShips) {
            isSending = true;
            audioSystem.playSound(SOUNDS.SHIP_LAUNCH);
            dispatch('send', {
                shipCount,
                destinationPlanetId: selectedDestinationId
            });
        }
    }

    function handleClose() {
        isSending = false;
        dispatch('close');
    }

    function handleKeydown(event: KeyboardEvent) {
        if (event.key === 'Escape') {
            handleClose();
        }
    }

    function handleOverlayClick(event: MouseEvent) {
        handleClose();
    }

    function handleModalClick(event: MouseEvent) {
        event.stopPropagation();
    }

    function handleModalKeydown(event: KeyboardEvent) {
        event.stopPropagation();
    }
</script>

<div class="modal-overlay" onclick={handleOverlayClick} onkeydown={handleKeydown} role="button" tabindex="-1">
    <div class="modal" onclick={handleModalClick} onkeydown={handleModalKeydown} role="presentation">
        <header>
            <h2>Send Armada</h2>
            <button class="close-btn" onclick={handleClose}>×</button>
        </header>

        <div class="content">
            {#if !stillOwned}
                <div class="ownership-warning">⚠️ You no longer own this planet! It was conquered.</div>
            {/if}
            <div class="source-info" class:lost={!stillOwned}>
                <span class="label">From:</span>
                <span class="planet-name" style="color: {sourcePlayer?.color || '#e5e7eb'}"
                    >{currentSourcePlanet.name}</span
                >
                <span class="ships">({currentSourcePlanet.ships} ships available)</span>
            </div>

            {#if selectedDestination}
                <div
                    class="destination-info"
                    class:friendly={selectedDestination.ownerId === currentPlayerId}
                    class:neutral={selectedDestination.ownerId === null}
                    class:enemy={selectedDestination.ownerId !== null &&
                        selectedDestination.ownerId !== currentPlayerId}
                >
                    <span class="label">To:</span>
                    <span class="planet-name" style="color: {destinationPlayer?.color || '#e5e7eb'}"
                        >{selectedDestination.name}</span
                    >
                    {#if selectedDestination.ownerId === currentPlayerId}
                        <span class="ships">(reinforcing)</span>
                    {:else}
                        <span class="ships">({selectedDestination.ships} defending ships)</span>
                    {/if}
                </div>
            {/if}

            <ShipCountSelector bind:shipCount {maxShips} {sliderMin} {sliderMax} />

            {#if selectedDestination}
                <div class="travel-info">
                    <p>Travel time: <strong>{travelTimeSeconds}s</strong></p>
                </div>
            {/if}
        </div>

        <footer>
            <button class="cancel-btn" onclick={handleClose}>Cancel</button>
            <button
                class="send-btn"
                onclick={handleSend}
                disabled={isSending || !stillOwned || selectedDestinationId === null || shipCount < 1 || maxShips < 1}
            >
                {isSending ? 'Sending...' : stillOwned ? 'Send Armada' : 'Planet Lost'}
            </button>
        </footer>
    </div>
</div>

<style>
    .modal-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0, 0, 0, 0.8);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
    }

    .modal {
        background: linear-gradient(145deg, #1e1e2e, #2a2a3e);
        border: 1px solid #4c1d95;
        border-radius: 12px;
        width: 90%;
        max-width: 500px;
        max-height: 80vh;
        overflow-y: auto;
        color: #e5e7eb;
    }

    header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 1rem 1.5rem;
        border-bottom: 1px solid #374151;
    }

    h2 {
        margin: 0;
        font-size: 1.25rem;
        color: #a78bfa;
    }

    .close-btn {
        background: none;
        border: none;
        color: #9ca3af;
        font-size: 1.5rem;
        cursor: pointer;
        padding: 0;
        line-height: 1;
    }

    .close-btn:hover {
        color: #e5e7eb;
    }

    .content {
        padding: 1.5rem;
    }

    .ownership-warning {
        background: rgba(239, 68, 68, 0.2);
        border: 1px solid #ef4444;
        color: #fca5a5;
        padding: 0.75rem;
        border-radius: 8px;
        margin-bottom: 1rem;
        text-align: center;
        font-weight: 500;
    }

    .source-info {
        background: rgba(168, 85, 247, 0.1);
        padding: 0.75rem;
        border-radius: 8px;
        margin-bottom: 1.5rem;
    }

    .source-info.lost {
        background: rgba(239, 68, 68, 0.1);
        opacity: 0.6;
    }

    .label {
        color: #9ca3af;
    }

    .planet-name {
        color: #e5e7eb;
        font-weight: 500;
        margin-left: 0.5rem;
    }

    .ships {
        color: #9ca3af;
        font-size: 0.9rem;
        margin-left: 0.5rem;
    }

    .destination-info {
        background: rgba(168, 85, 247, 0.1);
        padding: 0.75rem;
        border-radius: 8px;
        margin-bottom: 1.5rem;
    }

    .destination-info.friendly {
        background: rgba(34, 197, 94, 0.1);
        border: 1px solid rgba(34, 197, 94, 0.3);
    }

    .destination-info.neutral {
        background: rgba(156, 163, 175, 0.1);
        border: 1px solid rgba(156, 163, 175, 0.3);
    }

    .destination-info.enemy {
        background: rgba(239, 68, 68, 0.1);
        border: 1px solid rgba(239, 68, 68, 0.3);
    }

    .travel-info {
        background: rgba(255, 255, 255, 0.05);
        padding: 0.75rem;
        border-radius: 8px;
    }

    .travel-info p {
        margin: 0.25rem 0;
    }

    footer {
        display: flex;
        justify-content: flex-end;
        gap: 1rem;
        padding: 1rem 1.5rem;
        border-top: 1px solid #374151;
    }

    .cancel-btn {
        padding: 0.75rem 1.5rem;
        background: #374151;
        border: none;
        border-radius: 8px;
        color: #e5e7eb;
        cursor: pointer;
    }

    .cancel-btn:hover {
        background: #4b5563;
    }

    .send-btn {
        padding: 0.75rem 1.5rem;
        background: linear-gradient(135deg, #7c3aed, #a855f7);
        border: none;
        border-radius: 8px;
        color: white;
        font-weight: 600;
        cursor: pointer;
    }

    .send-btn:hover:not(:disabled) {
        background: linear-gradient(135deg, #6d28d9, #9333ea);
    }

    .send-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }
</style>

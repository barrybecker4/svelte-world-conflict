<script lang="ts">
    import { onMount, onDestroy, createEventDispatcher } from 'svelte';
    import type { GalacticGameStateData, Planet as PlanetType } from '$lib/game/entities/gameTypes';
    import { GALACTIC_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { isGameCompleted, canPlayerInteract } from '$lib/client/utils/gameStateChecks';
    import { clearAllBattleAnimations } from '$lib/client/stores/battleAnimationStore';
    import { useAnimationTime } from '$lib/client/hooks/useAnimationTime';
    import { useDragAndDrop } from '$lib/client/interactions/useDragAndDrop';
    import { useBattleCoordinator } from '$lib/client/hooks/useBattleCoordinator';
    import { getAdjustedTooltipPosition, calculatePlanetTooltipPosition, screenToSVGCoordinates, findPlanetAtPosition } from '$lib/client/utils/svgCoordinates';
    import { computeBattleOverlayPositions } from '$lib/client/utils/battleOverlayLayout';
    import Planet from './Planet.svelte';
    import Armada from './Armada.svelte';
    import BattleAnimationOverlay from './battle-animation/BattleAnimationOverlay.svelte';
    import FloatingTextManager from './FloatingTextManager.svelte';
    import GalaxySVGDefinitions from './GalaxySVGDefinitions.svelte';
    import DragVisualization from './DragVisualization.svelte';
    import PlanetTooltip from './PlanetTooltip.svelte';
    import { Tooltip } from 'shared-ui';
    import type { TooltipData } from '$lib/client/feedback/TutorialTips';

    export let gameState: GalacticGameStateData;
    export let currentPlayerId: number | null = null;
    export let selectedPlanetId: number | null = null;
    export let hasResigned: boolean = false;
    export let onPlanetClick: (planet: PlanetType) => void = () => {};
    export let tutorialTooltips: TooltipData[] = [];
    export let onDismissTooltip: (tooltipId: string) => void = () => {};

    const dispatch = createEventDispatcher<{
        dragSend: { sourcePlanet: PlanetType; destinationPlanet: PlanetType };
        doubleClick: { planet: PlanetType };
    }>();

    let svgElement: SVGSVGElement;
    let floatingTextManager: FloatingTextManager;
    let hoveredPlanetId: number | null = null;

    // Use animation time hook
    const currentTime = useAnimationTime(() => !isGameCompleted(gameState));

    // Use drag and drop hook
    const { dragState, handlers } = useDragAndDrop({
        svgElement: () => svgElement,
        planets: () => gameState.planets,
        canDrag: (planetId: number) => {
            if (!canPlayerInteract(gameState, currentPlayerId, hasResigned)) {
                return false;
            }
            const planet = gameState.planets.find(p => p.id === planetId);
            return planet?.ownerId === currentPlayerId && (planet?.ships ?? 0) > 0;
        },
        onDragComplete: (sourcePlanet: PlanetType, destinationPlanet: PlanetType) => {
            dispatch('dragSend', { sourcePlanet, destinationPlanet });
        },
        onDoubleClick: (planet: PlanetType) => {
            // Dispatch double-click event to open build dialog
            if (planet.ownerId === currentPlayerId) {
                dispatch('doubleClick', { planet });
            }
        }
    });

    // Use battle coordinator hook (doesn't need a reactive gameState parameter)
    const {
        battleAnimations,
        hasAnimationAtPlanet,
        getDisplayPlanet,
        processReplays,
        pendingEliminationTexts
    } = useBattleCoordinator();

    onMount(() => {
        // Process any existing battle replays when component mounts
        if (gameState.recentBattleReplays?.length > 0) {
            console.log(`[GalaxyMap] Mount: ${gameState.recentBattleReplays.length} battle replays to play`);
            processReplays(gameState);
        }
    });

    onDestroy(() => {
        // Clean up battle animations
        clearAllBattleAnimations();
    });

    // Process battle replays reactively
    $: processReplays(gameState);

    function handlePlanetClick(planet: PlanetType) {
        onPlanetClick(planet);
    }

    function handlePlanetPointerDown(planet: PlanetType, event: PointerEvent) {
        handlers.handlePointerDown(planet, event);
    }

    function handlePlanetDoubleClick(planet: PlanetType) {
        // Check if player can interact before processing double-click
        if (!canPlayerInteract(gameState, currentPlayerId, hasResigned)) {
            return;
        }

        // The handler will call onDoubleClick callback which dispatches the event
        handlers.handleDoubleClick(planet);
    }

    function getPlanetById(id: number): PlanetType | undefined {
        return gameState.planets.find(p => p.id === id);
    }

    // Fallback double-click handler for clicks that might not hit planet elements directly
    // This is needed when the SVG has borders due to aspect ratio preservation
    let lastSvgPointerDownTime = 0;
    let lastSvgPointerDownPlanetId: number | null = null;

    function handleSvgPointerDown(event: PointerEvent) {
        if (!svgElement) return;
        
        // Skip if the click target is within a planet element (let planet handler process it)
        const target = event.target as Element;
        if (target && (target.closest('.planet') || target.classList.contains('planet'))) {
            return;
        }
        
        // Check if player can interact
        if (!canPlayerInteract(gameState, currentPlayerId, hasResigned)) {
            return;
        }

        // Convert click coordinates to SVG coordinates
        const coords = screenToSVGCoordinates(event, svgElement);
        if (!coords) return;

        // Find planet at this position
        const planet = findPlanetAtPosition(gameState.planets, coords.x, coords.y, 30);
        if (!planet || planet.ownerId !== currentPlayerId) return;

        // Check for double-click timing (within 300ms) - same logic as useDragAndDrop
        const now = Date.now();
        const timeSinceLastClick = now - lastSvgPointerDownTime;
        
        if (lastSvgPointerDownPlanetId === planet.id && timeSinceLastClick < 300 && timeSinceLastClick > 0) {
            // Double-click detected
            event.preventDefault();
            event.stopPropagation();
            lastSvgPointerDownTime = 0;
            lastSvgPointerDownPlanetId = null;
            handlePlanetDoubleClick(planet);
        } else {
            // First click - prevent default so browser does not double-tap zoom on second tap
            event.preventDefault();
            event.stopPropagation();
            lastSvgPointerDownTime = now;
            lastSvgPointerDownPlanetId = planet.id;
        }
    }

    $: width = GALACTIC_CONSTANTS.GALAXY_WIDTH;
    $: height = GALACTIC_CONSTANTS.GALAXY_HEIGHT;

    const OVERLAY_WIDTH = 200;
    const OVERLAY_HEIGHT = 88;
    $: battleOverlayPositions = computeBattleOverlayPositions(
        $battleAnimations,
        gameState.planets,
        OVERLAY_WIDTH,
        OVERLAY_HEIGHT
    );
</script>

<div class="galaxy-container">
    <svg
        bind:this={svgElement}
        viewBox="0 0 {width} {height}"
        preserveAspectRatio="xMidYMid meet"
        class="galaxy-map"
        data-testid="galaxy-map"
        on:pointerdown={handleSvgPointerDown}
    >
        <!-- SVG Definitions and Background -->
        <GalaxySVGDefinitions />

        <!-- Armadas (draw first so they appear behind planets) -->
        {#each gameState.armadas as armada (armada.id)}
            {@const sourcePlanet = getPlanetById(armada.sourcePlanetId)}
            {@const destPlanet = getPlanetById(armada.destinationPlanetId)}
            {#if sourcePlanet && destPlanet}
                <Armada
                    {armada}
                    {sourcePlanet}
                    destinationPlanet={destPlanet}
                    currentTime={$currentTime}
                />
            {/if}
        {/each}

        <!-- Planets -->
        {#each gameState.planets as planet (planet.id)}
            {#key $battleAnimations}
                {@const displayPlanet = getDisplayPlanet(planet, $battleAnimations)}
                {@const isOwned = displayPlanet.ownerId === currentPlayerId}
                {@const canMovePlanet = isOwned && displayPlanet.ships > 0}
                <Planet
                    planet={displayPlanet}
                    players={gameState.players}
                    productionRate={gameState.productionRate}
                    isSelected={selectedPlanetId === planet.id}
                    {isOwned}
                    canMove={canMovePlanet}
                    hasBattle={hasAnimationAtPlanet(planet.id, $battleAnimations)}
                    on:click={() => handlePlanetClick(planet)}
                    on:pointerdown={(e) => handlePlanetPointerDown(planet, e)}
                    on:dblclick={() => handlePlanetDoubleClick(planet)}
                    on:hoverstart={(e) => hoveredPlanetId = e.detail.planetId}
                    on:hoverend={() => hoveredPlanetId = null}
                />
            {/key}
        {/each}

        <!-- Battle Animations -->
        {#each [...$battleAnimations.values()] as animationState (animationState.replay.id)}
            {@const battlePlanet = gameState.planets.find(p => p.id === animationState.replay.planetId)}
            {@const position = battleOverlayPositions.get(animationState.replay.id)}
            {#if battlePlanet && position}
                <BattleAnimationOverlay
                    {animationState}
                    planet={battlePlanet}
                    {position}
                />
            {/if}
        {/each}

        <!-- Drag Visualization -->
        <DragVisualization
            isDragging={$dragState.isDragging}
            sourcePlanet={$dragState.sourcePlanet}
            currentX={$dragState.currentX}
            currentY={$dragState.currentY}
        />

        <!-- Tooltips Layer (rendered last so they appear on top) -->
        {#if hoveredPlanetId !== null}
            {@const hoveredPlanet = gameState.planets.find(p => p.id === hoveredPlanetId)}
            {#if hoveredPlanet && selectedPlanetId !== hoveredPlanetId}
                {@const tooltipPosition = calculatePlanetTooltipPosition(hoveredPlanet)}
                <PlanetTooltip
                    planet={hoveredPlanet}
                    players={gameState.players}
                    productionRate={gameState.productionRate}
                    x={tooltipPosition.x}
                    y={tooltipPosition.y}
                />
            {/if}
        {/if}
    </svg>
</div>

<!-- Floating Text Manager -->
<FloatingTextManager
    bind:this={floatingTextManager}
    {gameState}
    {svgElement}
    battleAnimations={$battleAnimations}
    {pendingEliminationTexts}
/>

<!-- Tutorial Tooltips (rendered outside SVG, positioned absolutely) -->
{#each tutorialTooltips as tooltip (tooltip.id)}
    {@const adjustedPosition = getAdjustedTooltipPosition(svgElement, tooltip.x, tooltip.y)}
    <Tooltip
        id={tooltip.id}
        x={adjustedPosition.x}
        y={adjustedPosition.y}
        text={tooltip.text}
        width={tooltip.width || 14}
        onDismiss={onDismissTooltip}
    />
{/each}

<style>
    .galaxy-container {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        background: radial-gradient(ellipse at center, #1a1a2e 0%, #0f0f1a 100%);
    }

    .galaxy-map {
        width: 100%;
        height: 100%;
        user-select: none;
        touch-action: none;
        -webkit-user-select: none;
    }

    /* Tutorial tooltips are positioned absolutely relative to galaxy-container */
    :global(.galaxy-container) {
        position: relative;
    }
</style>

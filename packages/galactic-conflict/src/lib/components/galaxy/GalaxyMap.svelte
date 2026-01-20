<script lang="ts">
    import { onMount, onDestroy, createEventDispatcher } from 'svelte';
    import type { GalacticGameStateData, Planet as PlanetType } from '$lib/game/entities/gameTypes';
    import { GALACTIC_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { isGameCompleted, canPlayerInteract } from '$lib/client/utils/gameStateChecks';
    import { clearAllBattleAnimations } from '$lib/client/stores/battleAnimationStore';
    import { useAnimationTime } from '$lib/client/hooks/useAnimationTime';
    import { useDragAndDrop } from '$lib/client/interactions/useDragAndDrop';
    import { useBattleCoordinator } from '$lib/client/hooks/useBattleCoordinator';
    import { getPlanetRadius } from '$lib/game/entities/Planet';
    import Planet from './Planet.svelte';
    import Armada from './Armada.svelte';
    import BattleAnimationOverlay from './battle-animation/BattleAnimationOverlay.svelte';
    import FloatingTextManager from './FloatingTextManager.svelte';
    import GalaxySVGDefinitions from './GalaxySVGDefinitions.svelte';
    import DragVisualization from './DragVisualization.svelte';
    import PlanetTooltip from './PlanetTooltip.svelte';
    import { TOOLTIP_WIDTH } from './tooltipConstants';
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
        // Check if player can interact
        if (!canPlayerInteract(gameState, currentPlayerId, hasResigned)) {
            return;
        }

        handlers.handleDoubleClick(planet);

        if (planet.ownerId === currentPlayerId) {
            dispatch('doubleClick', { planet });
        }
    }

    function getPlanetById(id: number): PlanetType | undefined {
        return gameState.planets.find(p => p.id === id);
    }

    /**
     * Adjust tooltip position to account for SVG viewBox scaling within container
     * The SVG uses preserveAspectRatio="xMidYMid meet", so it may not fill the container
     * This converts SVG-relative percentages to container-relative percentages
     */
    function getAdjustedTooltipPosition(tooltip: TooltipData): { x: number; y: number } {
        if (!svgElement) {
            return { x: tooltip.x, y: tooltip.y };
        }

        const container = svgElement.parentElement;
        if (!container) {
            return { x: tooltip.x, y: tooltip.y };
        }

        const svgRect = svgElement.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const viewBox = svgElement.viewBox.baseVal;

        // Calculate how the SVG is scaled and positioned within the container
        const scaleX = svgRect.width / viewBox.width;
        const scaleY = svgRect.height / viewBox.height;
        const scale = Math.min(scaleX, scaleY); // preserveAspectRatio uses the smaller scale

        // Calculate actual SVG dimensions within container (accounting for aspect ratio)
        const actualSvgWidth = viewBox.width * scale;
        const actualSvgHeight = viewBox.height * scale;

        // Calculate offset from container edges (centered)
        const offsetX = (containerRect.width - actualSvgWidth) / 2;
        const offsetY = (containerRect.height - actualSvgHeight) / 2;

        // Convert SVG percentage to container percentage
        // tooltip.x and tooltip.y are percentages (0-100) of the SVG viewBox
        const svgXPercent = tooltip.x / 100;
        const svgYPercent = tooltip.y / 100;

        // Calculate position in container pixels
        const containerX = offsetX + (svgXPercent * actualSvgWidth);
        const containerY = offsetY + (svgYPercent * actualSvgHeight);

        // Convert back to container percentages
        const containerXPercent = (containerX / containerRect.width) * 100;
        const containerYPercent = (containerY / containerRect.height) * 100;

        return {
            x: containerXPercent,
            y: containerYPercent
        };
    }

    $: width = GALACTIC_CONSTANTS.GALAXY_WIDTH;
    $: height = GALACTIC_CONSTANTS.GALAXY_HEIGHT;
</script>

<div class="galaxy-container">
    <svg
        bind:this={svgElement}
        viewBox="0 0 {width} {height}"
        preserveAspectRatio="xMidYMid meet"
        class="galaxy-map"
        data-testid="galaxy-map"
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
            {#if battlePlanet}
                <BattleAnimationOverlay
                    {animationState}
                    planet={battlePlanet}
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
                {@const radius = getPlanetRadius(hoveredPlanet.volume)}
                {@const TOOLTIP_HEIGHT = 100}
                {@const TOOLTIP_OFFSET = 8}
                {@const spaceOnRight = GALACTIC_CONSTANTS.GALAXY_WIDTH - (hoveredPlanet.position.x + radius)}
                {@const spaceOnLeft = hoveredPlanet.position.x - radius}
                {@const showTooltipOnLeft = spaceOnRight < TOOLTIP_WIDTH + TOOLTIP_OFFSET && spaceOnLeft > TOOLTIP_WIDTH + TOOLTIP_OFFSET}
                {@const tooltipX = showTooltipOnLeft
                    ? hoveredPlanet.position.x - radius - TOOLTIP_WIDTH - TOOLTIP_OFFSET
                    : hoveredPlanet.position.x + radius + TOOLTIP_OFFSET}
                {@const tooltipY = Math.max(5, Math.min(hoveredPlanet.position.y - TOOLTIP_HEIGHT / 2, GALACTIC_CONSTANTS.GALAXY_HEIGHT - TOOLTIP_HEIGHT - 5))}
                <PlanetTooltip
                    planet={hoveredPlanet}
                    players={gameState.players}
                    productionRate={gameState.productionRate}
                    x={tooltipX}
                    y={tooltipY}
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
    {@const adjustedPosition = getAdjustedTooltipPosition(tooltip)}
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

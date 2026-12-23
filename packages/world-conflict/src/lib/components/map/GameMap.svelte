<script lang="ts">
    import type { Region, Player, GameStateData } from '#lib/game/entities/gameTypes.js';
    import { getPlayerMapColor } from '#lib/game/constants/playerConfigs.js';
    import {
        getBorderColor as getBorderColorFromUtil,
        getBorderWidth as getBorderWidthFromUtil,
        getInnerBorderColor as getInnerBorderColorFromUtil,
        canHighlightForTurn as canHighlightForTurnFromUtil,
        isWinnerRegion as isWinnerRegionFromUtil,
        canInteract as canInteractFromUtil,
        canInteractWithTemple as canInteractWithTempleFromUtil
    } from './mapRegionStyle';
    import type { TooltipData } from '#lib/client/feedback/TutorialTips.js';
    import {
        screenToSVGCoordinates,
        findRegionAtPosition,
        getAdjustedTooltipPosition
    } from '#lib/client/utils/svgCoordinates.js';
    import SvgDefinitions from './SvgDefinitions.svelte';
    import RegionRenderer from './RegionRenderer.svelte';
    import Army from './Army.svelte';
    import SmokeLayer from './SmokeLayer.svelte';
    import { Tooltip } from 'shared-ui';

    export let regions: Region[] = [];
    export let gameState: GameStateData | null = null;
    export let currentPlayer: Player | null = null;
    export let onRegionClick: (region: Region) => void = () => {};
    export let onTempleClick: (regionIndex: number) => void = () => {};
    export let selectedRegion: Region | null = null;
    export let validTargetRegions: number[] = [];
    export let isPreviewMode = false;
    export let showTurnHighlights: boolean = true;
    export let previewMode: boolean = false;
    export let mapContainer: HTMLElement | undefined = undefined;
    export let tutorialTips: TooltipData[] = [];
    export let onDismissTooltip: (tooltipId: string) => void = () => {};
    export let battleInProgress: boolean = false;

    const NEUTRAL_COLOR = '#c2b5a3';

    let mapContainerElement: HTMLDivElement;
    let svgElement: SVGSVGElement;
    let battlesInProgress = new Set<number>();

    // Bind the internal element to the exported prop
    $: if (mapContainerElement && !mapContainer) {
        mapContainer = mapContainerElement;
    }

    $: currentTurnPlayer = gameState?.players?.find(p => p.slotIndex === gameState.currentPlayerSlot) || null;

    // Reactive set of movable region indices
    // Explicitly reference all dependencies so Svelte knows to re-run when they change
    $: movableRegionIndices = (() => {
        // These references ensure Svelte tracks these as dependencies
        const _deps = [showTurnHighlights, effectivePreviewMode, gameState, currentTurnPlayer, currentPlayer, regions];
        void _deps;

        if (!showTurnHighlights || effectivePreviewMode) {
            return new Set<number>();
        }

        return new Set(
            regions
                .filter(r =>
                    canHighlightForTurnFromUtil(
                        r,
                        gameState,
                        currentTurnPlayer,
                        currentPlayer,
                        showTurnHighlights,
                        effectivePreviewMode
                    )
                )
                .map(r => r.index)
        );
    })();

    // Only genuine neighbor indices count as targets (Set avoids Array/String.includes quirks).
    $: validTargetSet = new Set(Array.isArray(validTargetRegions) ? validTargetRegions : []);

    // Auto-detect preview mode
    $: detectedPreviewMode = !currentPlayer && gameState !== null;
    $: effectivePreviewMode = isPreviewMode || detectedPreviewMode || previewMode;

    // Update battles in progress
    $: {
        if (gameState?.battlesInProgress) {
            battlesInProgress = new Set(gameState.battlesInProgress);
        }
    }

    // Reactive map of region colors - forces re-render when gameState.ownersByRegion changes
    // This is needed because Svelte's keyed {#each} doesn't automatically re-evaluate
    // expressions when dependencies outside the loop key change
    $: regionColorMap = (() => {
        const colors: Record<number, string> = {};
        if (!gameState?.ownersByRegion) {
            return colors;
        }
        for (const region of regions) {
            const ownerIndex = gameState.ownersByRegion[region.index];
            if (ownerIndex === undefined || ownerIndex === -1) {
                colors[region.index] = NEUTRAL_COLOR;
            } else {
                const owner = gameState.players?.find(p => p.slotIndex === ownerIndex);
                colors[region.index] = owner ? getPlayerMapColor(owner.slotIndex) : NEUTRAL_COLOR;
            }
        }
        return colors;
    })();

    function getRegionColor(region: Region): string {
        return regionColorMap[region.index] ?? NEUTRAL_COLOR;
    }

    function getBorderColor(region: Region): string {
        return getBorderColorFromUtil(region, selectedRegion);
    }

    function getBorderWidth(region: Region): number {
        return getBorderWidthFromUtil(region, selectedRegion);
    }

    function getInnerBorderColor(
        region: Region,
        isSelected: boolean,
        isValidTarget: boolean,
        isWinnerRegion: boolean
    ): string {
        return getInnerBorderColorFromUtil(region, gameState, currentPlayer, isSelected, isValidTarget, isWinnerRegion);
    }

    function canHighlightForTurn(region: Region): boolean {
        return canHighlightForTurnFromUtil(
            region,
            gameState,
            currentTurnPlayer,
            currentPlayer,
            showTurnHighlights,
            effectivePreviewMode
        );
    }

    function isWinnerRegion(region: Region): boolean {
        return isWinnerRegionFromUtil(region, gameState);
    }

    function canInteract(): boolean {
        return canInteractFromUtil(effectivePreviewMode, gameState, currentPlayer, battleInProgress);
    }

    function canInteractWithTemple(): boolean {
        return canInteractWithTempleFromUtil(effectivePreviewMode, gameState, currentPlayer, battleInProgress);
    }

    function handleRegionClick(region: Region): void {
        if (!canInteract()) return;
        onRegionClick(region);
    }

    /**
     * Handle map clicks via coordinate lookup so region selection works
     * regardless of viewport aspect ratio and layer stacking (e.g. armies on top).
     */
    function handleMapClick(event: MouseEvent): void {
        if (event.button !== 0 || !svgElement) return;
        const svgPoint = screenToSVGCoordinates(event as PointerEvent, svgElement);
        if (!svgPoint) return;
        const region = findRegionAtPosition(regions, svgPoint.x, svgPoint.y);
        if (!region) return;
        if ((event.target as Element)?.closest?.('.temple-group.clickable')) return;
        handleRegionClick(region);
        event.preventDefault();
        event.stopPropagation();
    }

    function handleTempleClick(regionIndex: number): void {
        if (!canInteractWithTemple()) return;
        onTempleClick(regionIndex);
    }
</script>

<div class="game-map" bind:this={mapContainerElement}>
    <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions - map uses coordinate-based region lookup; regions have their own keyboard handlers -->
    <svg class="map-svg" viewBox="0 0 800 600" bind:this={svgElement} on:click|capture={handleMapClick}>
        <SvgDefinitions {gameState} {battlesInProgress} />

        <!-- Regions layer (bottom) -->
        <g filter="url(#regionShadow)">
            {#each regions as region (`${region.index}-${gameState?.ownersByRegion?.[region.index] ?? 'n'}`)}
                {@const gameHasEnded = !!gameState?.endResult}
                {@const isSelected = gameHasEnded
                    ? false
                    : selectedRegion
                      ? selectedRegion.index === region.index
                      : false}
                {@const isValidTarget = gameHasEnded ? false : validTargetSet.has(region.index)}
                {@const isMovable = gameHasEnded ? false : movableRegionIndices.has(region.index)}
                {@const isWinner = isWinnerRegion(region)}
                {@const hasMovesRemaining = !!(gameState && gameState.movesRemaining > 0)}
                {@const isMyTurn = !!(
                    currentPlayer &&
                    gameState &&
                    currentPlayer.slotIndex === gameState.currentPlayerSlot
                )}
                {@const isClickable = !!(hasMovesRemaining && isMyTurn && !gameHasEnded)}
                {@const innerBorderOpacity = isWinner
                    ? 0.85
                    : isSelected
                      ? 0.75
                      : isValidTarget
                        ? 0.65
                        : isMovable
                          ? 0.55
                          : 0}
                {@const soldierCount = gameState?.soldiersByRegion?.[region.index]?.length || 0}
                {@const canHighlightProp = isMovable || isWinner}
                {@const regionFillColor = regionColorMap[region.index] ?? '#c2b5a3'}
                <RegionRenderer
                    {region}
                    {gameState}
                    {regions}
                    {isValidTarget}
                    {isSelected}
                    isPreviewMode={effectivePreviewMode}
                    canHighlight={isMovable || isWinner}
                    isBattleInProgress={battlesInProgress.has(region.index)}
                    fillColor={regionFillColor}
                    borderColor={getBorderColor(region)}
                    borderWidth={getBorderWidth(region)}
                    innerBorderColor={isSelected || isMovable || isValidTarget || isWinner
                        ? getInnerBorderColor(region, isSelected, isValidTarget, isWinner)
                        : ''}
                    innerBorderWidth={isWinner ? 14 : isSelected ? 12 : 10}
                    {innerBorderOpacity}
                    {isClickable}
                    onRegionClick={handleRegionClick}
                    onTempleClick={handleTempleClick}
                    renderArmies={false}
                />
            {/each}
        </g>

        <!-- Armies layer (top) - rendered above all regions -->
        <g class="armies-layer">
            {#each regions as region (region.index)}
                {@const soldierCount = gameState?.soldiersByRegion?.[region.index]?.length || 0}
                {@const hasTemple = gameState?.templesByRegion?.[region.index] !== undefined}
                {#if soldierCount > 0}
                    <Army x={region.x} y={region.y} {hasTemple} {gameState} {regions} {region} />
                {/if}
            {/each}
        </g>

        <!-- Smoke layer (top-most) - rendered above everything -->
        <SmokeLayer />
    </svg>

    <!-- Tutorial Tooltips (passthrough so touch/drag works on map when tooltip is visible) -->
    {#each tutorialTips as tooltip (tooltip.id)}
        {@const adjustedPosition = getAdjustedTooltipPosition(svgElement, tooltip.x, tooltip.y)}
        <Tooltip
            id={tooltip.id}
            x={adjustedPosition.x}
            y={adjustedPosition.y}
            text={tooltip.text}
            width={tooltip.width || 7}
            passthrough={true}
            onDismiss={onDismissTooltip}
        />
    {/each}
</div>

<style>
    .game-map {
        --map-ocean-color: #5b9fd8;
        width: 100%;
        height: 100%;
        position: relative;
        overflow: hidden;
        background: var(--map-ocean-color);
        border-radius: 8px;
        touch-action: none;
    }

    .map-svg {
        width: 100%;
        height: 100%;
        touch-action: none;
    }

    /* Responsive adjustments */
    @media (max-width: 768px) {
        .game-map {
            font-size: 0.8rem;
        }
    }
</style>

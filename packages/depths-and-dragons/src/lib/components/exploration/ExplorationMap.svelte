<script lang="ts">
    import type { GameRecord } from '@dnd/game-core/types';
    import { buildMapViewForSlot } from '@dnd/game-core/map/explorationMap';
    import { computeTileBounds } from '@dnd/game-core/map/explorationMapGrid';
    import {
        activeBlueprintLevelLabel,
        exitButtonLabel,
        listCompassNavSlots,
        listLevelTransitionExits,
        listRoomExitsForSlot,
        type LevelTransitionExitView,
        type RoomExitView
    } from '@dnd/game-core/map/view/explorationMapFormat';
    import type { MapDirection } from '@dnd/game-core/map/directions/mapDirections';
    import { hitTestMapPointer } from '@dnd/game-core/map/view/mapPointerHit';
    import { paintRegionAppearanceOverlays } from '@dnd/game-core/map/render/mapAppearanceRender';
    import {
        paintCompass,
        paintCreatureMarkers,
        paintDoorMarkers,
        paintEntityMarkers,
        paintLandmarkMarkers,
        paintPlayerMarkers
    } from '@dnd/game-core/map/render/mapMarkerRender';
    import { TILE_PX } from '@dnd/game-core/map/render/mapRenderConstants';
    import { paintTileMap } from '@dnd/game-core/map/render/mapTileBaseRender';
    import {
        loadParchmentTileset,
        type ParchmentTileset
    } from '@dnd/game-core/map/render/parchmentTileset';
    import {
        computeFitScale,
        computeMapViewportTransform,
        screenToTileCoords
    } from '@dnd/game-core/map/view/mapViewport';
    import { partyInActiveCombat } from '@dnd/game-core/turn/combat/activeCombat';
    import { Button } from 'shared-ui';
    import {
        buildLocationLabels,
        buildOccupantsByLocation,
        spreadPlayerMarkersByLocation
    } from './explorationMapView';

    interface Props {
        game: GameRecord;
        playerSlot: number;
        onExit?: (exit: RoomExitView) => void;
        onTransition?: (transition: LevelTransitionExitView) => void;
    }

    let { game, playerSlot, onExit, onTransition }: Props = $props();

    const DIR_LABEL: Record<MapDirection, string> = {
        n: 'North',
        s: 'South',
        e: 'East',
        w: 'West'
    };
    const DIR_ORDER: MapDirection[] = ['n', 's', 'e', 'w'];

    const ZOOM_MIN = 0.5;
    const ZOOM_MAX = 4;
    const ZOOM_STEP = 1.25;

    let scale = $state(1);
    let panX = $state(0);
    let panY = $state(0);
    let userAdjusted = $state(false);
    let locationCount = $state(0);
    let dragging = $state(false);
    let dragStart = $state<{ x: number; y: number; panX: number; panY: number } | null>(null);
    let canvasEl: HTMLCanvasElement | undefined = $state();
    let mapContainerEl: HTMLDivElement | undefined = $state();
    let parchmentTileset = $state<ParchmentTileset | null>(null);
    let hoverTip = $state<string | null>(null);
    let tipX = $state(0);
    let tipY = $state(0);

    const map = $derived(game.dnd.explorationMap);
    const view = $derived(
        map ? buildMapViewForSlot(map, playerSlot, game.dnd.sheets, game.players) : null
    );

    const tileBounds = $derived(
        map && view
            ? computeTileBounds(map, view.visibleTiles)
            : { minX: 0, maxX: 1, minY: 0, maxY: 1 }
    );

    const mapPixelW = $derived((tileBounds.maxX - tileBounds.minX) * TILE_PX);
    const mapPixelH = $derived((tileBounds.maxY - tileBounds.minY) * TILE_PX);
    const displayAspect = 1;

    const locationLabels = $derived(view ? buildLocationLabels(view.locations) : new Map<string, string>());
    const occupantsByLocation = $derived(
        view ? buildOccupantsByLocation(view.positions) : new Map<string, string[]>()
    );
    const roomExits = $derived(listRoomExitsForSlot(game, playerSlot));
    const compassNav = $derived(listCompassNavSlots(game, playerSlot));
    const levelLabel = $derived(activeBlueprintLevelLabel(game));
    const levelTransitions = $derived.by(() => {
        const roomId = map?.positions[String(playerSlot)];
        return roomId ? listLevelTransitionExits(game, roomId) : [];
    });
    const combatLocksTravel = $derived(partyInActiveCombat(game, playerSlot));
    const travelLockedTitle =
        'Combat is active — type a flee or retreat action in chat to leave (e.g. "run east").';

    function handleExitClick(exit: RoomExitView): void {
        if (!exit.direction || exit.blocked || combatLocksTravel || !onExit) return;
        onExit(exit);
    }

    function resetViewport(): void {
        scale = 1;
        panX = 0;
        panY = 0;
        userAdjusted = false;
    }

    function zoomBy(factor: number): void {
        userAdjusted = true;
        scale = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, scale * factor));
    }

    function onWheel(e: WheelEvent): void {
        e.preventDefault();
        userAdjusted = true;
        const factor = e.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
        zoomBy(factor);
    }

    function onPointerDown(e: PointerEvent): void {
        if (e.button !== 0) return;
        dragging = true;
        dragStart = { x: e.clientX, y: e.clientY, panX, panY };
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
    }

    function onPointerMove(e: PointerEvent): void {
        if (dragging && dragStart) {
            userAdjusted = true;
            const el = e.currentTarget as HTMLDivElement;
            const rect = el.getBoundingClientRect();
            const dx = ((e.clientX - dragStart.x) / rect.width) * (mapPixelW / scale);
            const dy = ((e.clientY - dragStart.y) / rect.height) * (mapPixelH / scale);
            panX = dragStart.panX + dx;
            panY = dragStart.panY + dy;
        }
        updateHoverTip(e);
    }

    function onPointerUp(e: PointerEvent): void {
        dragging = false;
        dragStart = null;
        try {
            (e.currentTarget as Element).releasePointerCapture(e.pointerId);
        } catch {
            /* already released */
        }
    }

    function onPointerLeave(): void {
        hoverTip = null;
    }

    function updateHoverTip(e: PointerEvent): void {
        if (!mapContainerEl || !view || dragging) {
            hoverTip = null;
            return;
        }
        const rect = mapContainerEl.getBoundingClientRect();
        const cssW = rect.width;
        const cssH = rect.height;
        const fit = computeFitScale(cssW, cssH, mapPixelW, mapPixelH);
        const viewport = computeMapViewportTransform(
            cssW,
            cssH,
            mapPixelW,
            mapPixelH,
            scale * fit,
            panX,
            panY
        );
        const { tx, ty } = screenToTileCoords(
            e.clientX,
            e.clientY,
            rect,
            viewport,
            TILE_PX,
            tileBounds.minX,
            tileBounds.minY
        );
        const hit = hitTestMapPointer(tx, ty, view, locationLabels, occupantsByLocation);
        if (!hit) {
            hoverTip = null;
            return;
        }
        hoverTip = hit.text;
        tipX = e.clientX - rect.left + 12;
        tipY = e.clientY - rect.top + 12;
    }

    function resizeCanvasForDpr(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): {
        cssW: number;
        cssH: number;
    } {
        const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
        const cssW = canvas.clientWidth;
        const cssH = canvas.clientHeight;
        canvas.width = Math.floor(cssW * dpr);
        canvas.height = Math.floor(cssH * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);
        return { cssW, cssH };
    }

    function paintWorldLayer(
        ctx: CanvasRenderingContext2D,
        v: NonNullable<typeof view>,
        grid: NonNullable<typeof map>['grid']
    ): void {
        if (!grid) return;
        const ts = parchmentTileset;
        paintTileMap(ctx, grid, v.visibleTiles, tileBounds, TILE_PX, 0, 0, ts);
        paintRegionAppearanceOverlays(
            ctx,
            grid,
            v.visibleTiles,
            tileBounds,
            v.regions,
            v.regionAppearance,
            TILE_PX,
            0,
            0,
            ts
        );
        const spreadMarkers = spreadPlayerMarkersByLocation(v.playerTilePositions, v.positions);
        paintDoorMarkers(ctx, v.doorMarkers, tileBounds, TILE_PX, 0, 0, ts);
        paintLandmarkMarkers(ctx, v.landmarkMarkers, tileBounds, TILE_PX, 0, 0, ts);
        paintEntityMarkers(ctx, v.entityMarkers, tileBounds, TILE_PX, 0, 0);
        paintCreatureMarkers(ctx, v.creatureMarkers, tileBounds, TILE_PX, 0, 0);
        paintPlayerMarkers(ctx, spreadMarkers, tileBounds, TILE_PX, 0, 0);
    }

    function drawMap(): void {
        if (!canvasEl || !map?.grid || !view) return;
        const ctx = canvasEl.getContext('2d');
        if (!ctx) return;

        const { cssW, cssH } = resizeCanvasForDpr(canvasEl, ctx);
        const fit = computeFitScale(cssW, cssH, mapPixelW, mapPixelH);
        const viewport = computeMapViewportTransform(
            cssW,
            cssH,
            mapPixelW,
            mapPixelH,
            scale * fit,
            panX,
            panY
        );

        ctx.save();
        ctx.translate(viewport.offsetX, viewport.offsetY);
        ctx.scale(viewport.scale, viewport.scale);
        paintWorldLayer(ctx, view, map.grid);
        ctx.restore();

        paintCompass(ctx, cssW, cssH);
    }

    $effect(() => {
        const n = view?.locations.length ?? 0;
        if (n > locationCount && !userAdjusted) {
            resetViewport();
        }
        locationCount = n;
    });

    $effect(() => {
        if (typeof window === 'undefined') return;
        let cancelled = false;
        loadParchmentTileset().then((ts) => {
            if (!cancelled) {
                parchmentTileset = ts;
                drawMap();
            }
        });
        return () => {
            cancelled = true;
        };
    });

    $effect(() => {
        map;
        view;
        tileBounds;
        scale;
        panX;
        panY;
        canvasEl;
        parchmentTileset;
        drawMap();
    });

    $effect(() => {
        if (!mapContainerEl || typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(() => drawMap());
        ro.observe(mapContainerEl);
        return () => ro.disconnect();
    });
</script>

{#if map && view}
    <div class="map-panel">
        <div class="map-header">
            <span class="map-label">MAP{levelLabel ? ` · ${levelLabel}` : ''}</span>
            {#if view.locations.length > 0}
                <div class="map-zoom-btns">
                    <Button variant="ghost" size="sm" title="Zoom in" onclick={() => zoomBy(ZOOM_STEP)}>+</Button>
                    <Button variant="ghost" size="sm" title="Zoom out" onclick={() => zoomBy(1 / ZOOM_STEP)}>−</Button>
                    <Button variant="ghost" size="sm" title="Fit all locations" onclick={resetViewport}>Fit</Button>
                </div>
            {/if}
        </div>
        {#if onTransition && view.locations.length > 0 && levelTransitions.length > 0}
            {@const hereId = map?.positions[String(playerSlot)]}
            {@const hereLabel = hereId ? (locationLabels.get(hereId) ?? hereId) : ''}
            <div class="exits-row" aria-label="Level transitions">
                {#if hereLabel}
                    <span class="at-label">At {hereLabel}</span>
                {/if}
                {#each levelTransitions as transition (transition.toRoomId)}
                    <button
                        type="button"
                        class="exit-btn {combatLocksTravel ? 'exit-blocked' : 'exit-open'}"
                        disabled={combatLocksTravel}
                        title={combatLocksTravel ? travelLockedTitle : transition.label}
                        onclick={() => onTransition?.(transition)}
                    >
                        {transition.actionText}
                    </button>
                {/each}
            </div>
        {/if}
        {#if onExit && view.locations.length > 0 && roomExits.some((e) => e.direction)}
            <div class="exits-section">
                <div class="exits-row" aria-label="Room exits">
                    {#each compassNav as slot (slot.direction)}
                        {#if slot.status === 'no_passage'}
                            <button
                                type="button"
                                class="exit-btn exit-blocked"
                                disabled
                                title={`${DIR_LABEL[slot.direction]}: no passage from here`}
                            >
                                {DIR_LABEL[slot.direction]} (no passage)
                            </button>
                        {:else}
                            {#each slot.exits as exit (`${slot.direction}-${exit.roomId}`)}
                                <button
                                    type="button"
                                    class="exit-btn {exit.blocked || combatLocksTravel ? 'exit-blocked' : 'exit-open'}"
                                    disabled={exit.blocked || combatLocksTravel}
                                    title={combatLocksTravel
                                        ? travelLockedTitle
                                        : exit.blocked
                                          ? `${DIR_LABEL[slot.direction]} blocked (${exit.blockReason ?? 'blocked'})`
                                          : `${DIR_LABEL[slot.direction]} to ${exit.label}`}
                                    onclick={() => handleExitClick(exit)}
                                >
                                    {exitButtonLabel(exit, roomExits)}{exit.blocked ? ' (blocked)' : ''}
                                </button>
                            {/each}
                        {/if}
                    {/each}
                </div>
                {#if combatLocksTravel}
                    <p class="map-hint combat-hint">
                        Combat — map travel locked. Type flee/retreat in chat to leave the room.
                    </p>
                {:else if levelTransitions.length === 0}
                    <p class="map-hint">
                        Compass shows every direction from this spot; only unblocked buttons are passable.
                    </p>
                {/if}
            </div>
        {/if}
        {#if view.locations.length === 0}
            <p class="map-empty">No areas mapped yet — explore to reveal the world.</p>
        {:else}
            <div
                bind:this={mapContainerEl}
                class="map-viewport {dragging ? 'cursor-grabbing' : 'cursor-grab'}"
                style:aspect-ratio={displayAspect}
                role="img"
                aria-label="Exploration map — hover a room for its name"
                onwheel={onWheel}
                onpointerdown={onPointerDown}
                onpointermove={onPointerMove}
                onpointerup={onPointerUp}
                onpointercancel={onPointerUp}
                onpointerleave={onPointerLeave}
            >
                <canvas bind:this={canvasEl} class="h-full w-full"></canvas>
                {#if hoverTip}
                    <div
                        class="hover-tip"
                        style:left="{tipX}px"
                        style:top="{tipY}px"
                        role="tooltip"
                    >
                        {hoverTip}
                    </div>
                {/if}
            </div>
        {/if}
    </div>
{/if}

<style>
    .map-panel {
        width: 100%;
        flex-shrink: 0;
        border-top: 1px solid #0d1526;
        padding: 0.65rem 0.75rem;
        box-sizing: border-box;
    }

    .map-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 0.45rem;
    }

    .map-label {
        font-size: 0.58rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        color: #1e3a5f;
    }

    .map-zoom-btns {
        display: flex;
        gap: 0.2rem;
    }


    .exits-section {
        margin-bottom: 0.5rem;
    }

    .exits-row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.3rem;
        margin-bottom: 0.3rem;
        align-items: center;
    }

    .at-label {
        font-size: 0.6rem;
        color: #334155;
        margin-right: 0.2rem;
    }

    .exit-btn {
        border-radius: 4px;
        font-size: 0.62rem;
        font-weight: 600;
        padding: 0.22rem 0.5rem;
        cursor: pointer;
    }

    .exit-open {
        background: rgba(59, 130, 246, 0.1);
        border: 1px solid rgba(59, 130, 246, 0.35);
        color: #60a5fa;
    }

    .exit-open:hover {
        background: rgba(59, 130, 246, 0.18);
    }

    .exit-blocked {
        background: rgba(10, 15, 30, 0.6);
        border: 1px solid rgba(30, 46, 80, 0.3);
        color: #1a2d40;
        cursor: not-allowed;
    }

    .map-hint {
        font-size: 0.6rem;
        color: #1e3a5f;
        margin: 0;
    }

    .combat-hint {
        color: rgba(180, 83, 9, 0.7);
    }

    .map-empty {
        font-size: 0.68rem;
        color: #1e3a5f;
        margin: 0;
    }

    .map-viewport {
        width: 100%;
        aspect-ratio: 1;
        background: #030712;
        border: 1px solid #0d1526;
        border-radius: 5px;
        padding: 4px;
        overflow: hidden;
        position: relative;
        touch-action: none;
        box-sizing: border-box;
        margin-top: 0.5rem;
    }

    .hover-tip {
        pointer-events: none;
        position: absolute;
        z-index: 10;
        max-width: 14rem;
        border-radius: 4px;
        border: 1px solid rgba(59, 130, 246, 0.2);
        background: rgba(3, 7, 18, 0.95);
        padding: 0.25rem 0.5rem;
        font-size: 0.7rem;
        line-height: 1.4;
        white-space: pre-line;
        color: #94a3b8;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
    }
</style>

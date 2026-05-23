<script lang="ts">
    import type { GameRecord } from '$lib/game/types';
    import { buildMapViewForSlot } from '$lib/game/map/explorationMap';
    import { computeTileBounds } from '$lib/game/map/explorationMapGrid';
    import { hitTestMapPointer } from '$lib/game/map/mapPointerHit';
    import {
        paintCompass,
        paintCreatureMarkers,
        paintDoorMarkers,
        paintLandmarkMarkers,
        paintPlayerMarkers,
        paintRegionAppearanceOverlays,
        paintTileMap,
        TILE_PX
    } from '$lib/game/map/mapTileRender';
    import {
        computeFitScale,
        computeMapViewportTransform,
        displayedMapAspectRatio,
        screenToTileCoords
    } from '$lib/game/map/mapViewport';
    import { Button } from 'shared-ui';
    import {
        buildLocationLabels,
        buildOccupantsByLocation,
        spreadPlayerMarkersByLocation
    } from './explorationMapView';

    interface Props {
        game: GameRecord;
        playerSlot: number;
    }

    let { game, playerSlot }: Props = $props();

    const ZOOM_MIN = 0.5;
    const ZOOM_MAX = 4;
    const ZOOM_STEP = 1.25;
    /** Cap the map viewport's height to its width so it never grows taller than the scene image. */
    const MIN_DISPLAY_ASPECT = 1;

    let scale = $state(1);
    let panX = $state(0);
    let panY = $state(0);
    let userAdjusted = $state(false);
    let locationCount = $state(0);
    let dragging = $state(false);
    let dragStart = $state<{ x: number; y: number; panX: number; panY: number } | null>(null);
    let canvasEl: HTMLCanvasElement | undefined = $state();
    let mapContainerEl: HTMLDivElement | undefined = $state();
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
    const displayAspect = $derived(displayedMapAspectRatio(mapPixelW, mapPixelH, MIN_DISPLAY_ASPECT));

    const locationLabels = $derived(view ? buildLocationLabels(view.locations) : new Map<string, string>());
    const occupantsByLocation = $derived(
        view ? buildOccupantsByLocation(view.positions) : new Map<string, string[]>()
    );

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
        paintTileMap(ctx, grid, v.visibleTiles, tileBounds, TILE_PX, 0, 0);
        paintRegionAppearanceOverlays(
            ctx,
            grid,
            v.visibleTiles,
            tileBounds,
            v.regions,
            v.regionAppearance,
            TILE_PX,
            0,
            0
        );
        const spreadMarkers = spreadPlayerMarkersByLocation(v.playerTilePositions, v.positions);
        paintDoorMarkers(ctx, v.doorMarkers, tileBounds, TILE_PX, 0, 0);
        paintLandmarkMarkers(ctx, v.landmarkMarkers, tileBounds, TILE_PX, 0, 0);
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
        map;
        view;
        tileBounds;
        scale;
        panX;
        panY;
        canvasEl;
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
    <div class="map-panel w-full shrink-0 rounded-lg border border-stone-700 bg-stone-900/60 p-2">
        <div class="mb-1 flex flex-wrap items-center justify-between gap-1">
            <p class="text-xs font-medium text-amber-100/90">Explored map</p>
            {#if view.locations.length > 0}
                <div class="flex flex-wrap items-center gap-0.5">
                    <Button variant="ghost" size="sm" title="Zoom in" onclick={() => zoomBy(ZOOM_STEP)}>+</Button>
                    <Button variant="ghost" size="sm" title="Zoom out" onclick={() => zoomBy(1 / ZOOM_STEP)}>−</Button>
                    <Button variant="ghost" size="sm" title="Fit all locations" onclick={resetViewport}>Fit</Button>
                </div>
            {/if}
        </div>
        {#if view.locations.length === 0}
            <p class="text-xs text-stone-500">No areas mapped yet — explore to reveal the world.</p>
        {:else}
            <div
                bind:this={mapContainerEl}
                class="map-viewport relative cursor-grab touch-none overflow-hidden rounded border border-stone-800 bg-[#0c0a09] {dragging
                    ? 'cursor-grabbing'
                    : ''}"
                style:aspect-ratio={displayAspect}
                role="img"
                aria-label="Exploration map"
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
                        class="pointer-events-none absolute z-10 max-w-[14rem] rounded border border-amber-900/50 bg-stone-950/95 px-2 py-1 text-xs leading-snug whitespace-pre-line text-amber-50 shadow-md"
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
    .map-viewport {
        width: 100%;
    }
</style>

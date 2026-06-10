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
    <div class="map-panel w-full shrink-0 rounded-lg border border-stone-700 bg-stone-900/60 p-2">
        <div class="mb-1 flex flex-wrap items-center justify-between gap-1">
            <p class="text-xs font-medium text-amber-100/90">
                Explored map{levelLabel ? ` — ${levelLabel}` : ''}
            </p>
            {#if view.locations.length > 0}
                <div class="flex flex-wrap items-center gap-0.5">
                    <Button variant="ghost" size="sm" title="Zoom in" onclick={() => zoomBy(ZOOM_STEP)}>+</Button>
                    <Button variant="ghost" size="sm" title="Zoom out" onclick={() => zoomBy(1 / ZOOM_STEP)}>−</Button>
                    <Button variant="ghost" size="sm" title="Fit all locations" onclick={resetViewport}>Fit</Button>
                </div>
            {/if}
        </div>
        {#if onTransition && view.locations.length > 0 && levelTransitions.length > 0}
            {@const hereId = map?.positions[String(playerSlot)]}
            {@const hereLabel = hereId ? (locationLabels.get(hereId) ?? hereId) : ''}
            <div class="mb-2 flex flex-wrap items-center gap-1" aria-label="Level transitions">
                {#if hereLabel}
                    <span class="text-[10px] text-stone-400">At {hereLabel}</span>
                {/if}
                {#each levelTransitions as transition (transition.toRoomId)}
                    <button
                        type="button"
                        class="exit-btn rounded border px-2 py-0.5 text-xs {combatLocksTravel
                            ? 'border-stone-700 text-stone-500'
                            : 'border-amber-700/80 text-amber-100 hover:border-amber-500 hover:bg-amber-950/50'}"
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
            <div class="mb-2 flex flex-col gap-1">
                <div class="flex flex-wrap gap-1" aria-label="Room exits">
                    {#each compassNav as slot (slot.direction)}
                        {#if slot.status === 'no_passage'}
                            <button
                                type="button"
                                class="exit-btn rounded border border-stone-800 px-2 py-0.5 text-xs text-stone-600"
                                disabled
                                title={`${DIR_LABEL[slot.direction]}: no passage from here`}
                            >
                                {DIR_LABEL[slot.direction]} (no passage)
                            </button>
                        {:else}
                            {#each slot.exits as exit (`${slot.direction}-${exit.roomId}`)}
                                <button
                                    type="button"
                                    class="exit-btn rounded border px-2 py-0.5 text-xs {exit.blocked || combatLocksTravel
                                        ? 'border-stone-700 text-stone-500'
                                        : 'border-amber-800/60 text-amber-100 hover:border-amber-600 hover:bg-amber-950/40'}"
                                    disabled={exit.blocked || combatLocksTravel}
                                    title={combatLocksTravel
                                        ? travelLockedTitle
                                        : exit.blocked
                                          ? `${DIR_LABEL[slot.direction]} blocked (${exit.blockReason ?? 'blocked'})`
                                          : `${DIR_LABEL[slot.direction]} to ${exit.label}`}
                                    onclick={() => handleExitClick(exit)}
                                >
                                    {exitButtonLabel(exit, roomExits)}{exit.blocked
                                        ? ' (blocked)'
                                        : ''}
                                </button>
                            {/each}
                        {/if}
                    {/each}
                </div>
                {#if combatLocksTravel}
                    <p class="text-[10px] text-amber-700/90">
                        Combat — map travel locked. Type flee/retreat in chat to leave the room.
                    </p>
                {:else if levelTransitions.length === 0}
                    <p class="text-[10px] text-stone-500">
                        Compass shows every direction from this spot; only unblocked buttons are
                        passable.
                    </p>
                {/if}
            </div>
        {/if}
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

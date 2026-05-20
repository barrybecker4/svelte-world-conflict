<script lang="ts">
    import type { GameRecord } from '$lib/game/types';
    import { buildMapViewForSlot } from '$lib/game/map/explorationMap';
    import { computeTileBounds } from '$lib/game/map/explorationMapGrid';
    import { paintPlayerMarkers, paintTileMap, TILE_PX } from '$lib/game/map/mapTileRender';
    import { Button } from 'shared-ui';

    interface Props {
        game: GameRecord;
        playerSlot: number;
    }

    let { game, playerSlot }: Props = $props();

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

    const playerLocationId = $derived(map?.positions[String(playerSlot)]);

    function posByLocation(locationId: string) {
        return view?.positions.filter((p) => p.locationId === locationId) ?? [];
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
        if (!dragging || !dragStart) return;
        userAdjusted = true;
        const el = e.currentTarget as HTMLDivElement;
        const rect = el.getBoundingClientRect();
        const dx = ((e.clientX - dragStart.x) / rect.width) * (mapPixelW / scale);
        const dy = ((e.clientY - dragStart.y) / rect.height) * (mapPixelH / scale);
        panX = dragStart.panX - dx;
        panY = dragStart.panY - dy;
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

    function drawMap(): void {
        if (!canvasEl || !map?.grid || !view) return;
        const ctx = canvasEl.getContext('2d');
        if (!ctx) return;

        const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
        const cssW = canvasEl.clientWidth;
        const cssH = canvasEl.clientHeight;
        canvasEl.width = Math.floor(cssW * dpr);
        canvasEl.height = Math.floor(cssH * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);

        const contentW = mapPixelW * scale;
        const contentH = mapPixelH * scale;
        const offsetX = (cssW - contentW) / 2 + panX;
        const offsetY = (cssH - contentH) / 2 + panY;

        ctx.save();
        ctx.translate(offsetX, offsetY);
        ctx.scale(scale, scale);

        paintTileMap(ctx, map.grid, view.visibleTiles, tileBounds, TILE_PX, 0, 0);

        const byLocation = new Map<string, typeof view.playerTilePositions>();
        for (const p of view.playerTilePositions) {
            const locId = view.positions.find((pos) => pos.slot === p.slot)?.locationId;
            if (!locId) continue;
            const list = byLocation.get(locId) ?? [];
            list.push(p);
            byLocation.set(locId, list);
        }
        const spreadMarkers: typeof view.playerTilePositions = [];
        for (const [, group] of byLocation) {
            group.forEach((p, i) => {
                const spread = (i - (group.length - 1) / 2) * 0.4;
                spreadMarkers.push({ ...p, x: p.x + spread, y: p.y });
            });
        }

        paintPlayerMarkers(ctx, spreadMarkers, tileBounds, TILE_PX, 0, 0);
        ctx.restore();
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
</script>

{#if map && view}
    <div class="rounded-lg border border-stone-700 bg-stone-900/60 p-2">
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
                class="relative h-52 w-full cursor-grab touch-none overflow-hidden rounded border border-stone-800 bg-[#0c0a09] {dragging
                    ? 'cursor-grabbing'
                    : ''}"
                role="img"
                aria-label="Exploration map"
                onwheel={onWheel}
                onpointerdown={onPointerDown}
                onpointermove={onPointerMove}
                onpointerup={onPointerUp}
                onpointercancel={onPointerUp}
            >
                <canvas bind:this={canvasEl} class="h-full w-full"></canvas>
            </div>
            <ul class="mt-1 max-h-24 space-y-0.5 overflow-y-auto text-xs text-stone-400" aria-label="Explored locations">
                {#each view.locations as loc (loc.id)}
                    {@const here = posByLocation(loc.id)}
                    <li
                        class="flex items-center gap-1.5 rounded px-1 py-0.5 {loc.id === playerLocationId
                            ? 'bg-amber-950/50 text-amber-100/90'
                            : ''}"
                    >
                        <span
                            class="h-2 w-2 shrink-0 rounded-full border border-stone-600"
                            style:background={here[0]?.color ?? '#57534e'}
                        ></span>
                        <span class="min-w-0 flex-1 truncate">{loc.label}</span>
                        {#if here.length > 0}
                            <span class="shrink-0 text-stone-500">
                                {here.map((p) => p.name).join(', ')}
                            </span>
                        {/if}
                    </li>
                {/each}
            </ul>
        {/if}
    </div>
{/if}

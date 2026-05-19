<script lang="ts">
    import type { GameRecord } from '$lib/game/types';
    import { buildMapViewForSlot, computeMapBounds } from '$lib/game/explorationMap';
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

    const map = $derived(game.dnd.explorationMap);
    const view = $derived(
        map ? buildMapViewForSlot(map, playerSlot, game.dnd.sheets, game.players) : null
    );

    const baseBounds = $derived(
        view ? computeMapBounds(view.locations) : computeMapBounds([])
    );

    const viewBox = $derived.by(() => {
        const w = Math.max(baseBounds.maxX - baseBounds.minX, 0.5) / scale;
        const h = Math.max(baseBounds.maxY - baseBounds.minY, 0.5) / scale;
        const cx = (baseBounds.minX + baseBounds.maxX) / 2 + panX;
        const cy = (baseBounds.minY + baseBounds.maxY) / 2 + panY;
        return `${cx - w / 2} ${cy - h / 2} ${w} ${h}`;
    });

    const playerLocationId = $derived(map?.positions[String(playerSlot)]);

    function posByLocation(locationId: string) {
        return view?.positions.filter((p) => p.locationId === locationId) ?? [];
    }

    function nodeSize(label: string): { w: number; h: number; corridor: boolean } {
        const corridor = /\b(corridor|passage|tunnel|hallway|stairs|landing|stairwell|hall)\b/i.test(
            label
        );
        return corridor ? { w: 0.55, h: 0.28, corridor: true } : { w: 0.75, h: 0.5, corridor: false };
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

    function panBy(dx: number, dy: number): void {
        userAdjusted = true;
        const w = baseBounds.maxX - baseBounds.minX;
        const h = baseBounds.maxY - baseBounds.minY;
        panX += dx * w * 0.15;
        panY += dy * h * 0.15;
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
        const w = baseBounds.maxX - baseBounds.minX;
        const h = baseBounds.maxY - baseBounds.minY;
        const el = e.currentTarget as SVGSVGElement;
        const rect = el.getBoundingClientRect();
        const dx = ((e.clientX - dragStart.x) / rect.width) * (w / scale);
        const dy = ((e.clientY - dragStart.y) / rect.height) * (h / scale);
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

    $effect(() => {
        const n = view?.locations.length ?? 0;
        if (n > locationCount && !userAdjusted) {
            resetViewport();
        }
        locationCount = n;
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
                    <span class="mx-0.5 text-stone-600">|</span>
                    <Button variant="ghost" size="sm" title="Pan up" onclick={() => panBy(0, -1)}>↑</Button>
                    <Button variant="ghost" size="sm" title="Pan down" onclick={() => panBy(0, 1)}>↓</Button>
                    <Button variant="ghost" size="sm" title="Pan left" onclick={() => panBy(-1, 0)}>←</Button>
                    <Button variant="ghost" size="sm" title="Pan right" onclick={() => panBy(1, 0)}>→</Button>
                </div>
            {/if}
        </div>
        {#if view.locations.length === 0}
            <p class="text-xs text-stone-500">No areas mapped yet — explore to reveal the world.</p>
        {:else}
            <svg
                class="h-52 w-full cursor-grab touch-none {dragging ? 'cursor-grabbing' : ''}"
                viewBox={viewBox}
                preserveAspectRatio="xMidYMid meet"
                role="img"
                aria-label="Exploration map"
                onwheel={onWheel}
                onpointerdown={onPointerDown}
                onpointermove={onPointerMove}
                onpointerup={onPointerUp}
                onpointercancel={onPointerUp}
            >
                {#each view.connections as conn (conn.from + conn.to)}
                    {@const a = view.locations.find((l) => l.id === conn.from)}
                    {@const b = view.locations.find((l) => l.id === conn.to)}
                    {#if a && b}
                        <line
                            x1={a.x}
                            y1={a.y}
                            x2={b.x}
                            y2={b.y}
                            stroke="#78716c"
                            stroke-width="0.2"
                            stroke-linecap="round"
                        />
                    {/if}
                {/each}
                {#each view.locations as loc (loc.id)}
                    {@const here = posByLocation(loc.id)}
                    {@const size = nodeSize(loc.label)}
                    <g transform="translate({loc.x}, {loc.y})">
                        <rect
                            x={-size.w / 2}
                            y={-size.h / 2}
                            width={size.w}
                            height={size.h}
                            rx={size.corridor ? 0.06 : 0.12}
                            fill={here.length > 0 ? '#44403c' : '#292524'}
                            stroke={here.some((p) => p.slot === playerSlot) ? '#fbbf24' : '#78716c'}
                            stroke-width="0.08"
                        >
                            <title>{loc.label}</title>
                        </rect>
                        {#each here as p, i (p.slot)}
                            <circle
                                cx={(i - (here.length - 1) / 2) * 0.35}
                                cy="-0.55"
                                r="0.18"
                                fill={p.color}
                                stroke={p.slot === playerSlot ? '#fef3c7' : '#1c1917'}
                                stroke-width="0.05"
                            >
                                <title>{p.name}{p.slot === playerSlot ? ' (you)' : ''}</title>
                            </circle>
                        {/each}
                    </g>
                {/each}
            </svg>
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

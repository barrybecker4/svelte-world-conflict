<script lang="ts">
    import type { MatchMode, PlayerSlot } from '#lib/game/entities/gameTypes.js';
    import { getPlayerColor } from '#lib/game/constants/playerConfigs.js';
    import { ARENAS, type ArenaId } from '#lib/game/maps/arenaDefs.js';
    import { teamLabel } from '#lib/game/teams/teams.js';
    import { spawnPadTooltipText } from '#lib/game/ui/spawnPadTooltip.js';
    import { drawArenaPreview } from '#lib/renderer/overview/arenaPreview.js';
    import { moveOrSwapSpawn } from '#lib/game/maps/spawnAssignments.js';

    interface Props {
        arenaId: ArenaId;
        playerSlots: PlayerSlot[];
        matchMode: MatchMode;
        onSlotsChange: (slots: PlayerSlot[]) => void;
    }

    let { arenaId, playerSlots, matchMode, onSlotsChange }: Props = $props();

    let canvasEl = $state<HTMLCanvasElement | null>(null);
    let overlayEl = $state<HTMLDivElement | null>(null);

    let dragFromPad = $state<number | null>(null);
    let dragX = $state(0);
    let dragY = $state(0);
    let hoveredPad = $state<number | null>(null);

    const def = $derived(ARENAS[arenaId]);
    const pads = $derived(def.spawns);
    const showTeams = $derived(matchMode === 'teams');

    const occupantByPad = $derived.by(() => {
        const map = new Map<number, PlayerSlot>();
        for (const slot of playerSlots) {
            if (typeof slot.spawnIndex === 'number') {
                map.set(slot.spawnIndex, slot);
            }
        }
        return map;
    });

    $effect(() => {
        if (!canvasEl) return;
        drawArenaPreview(canvasEl, arenaId);
    });

    function padStyle(fx: number, fy: number): string {
        return `left: ${fx * 100}%; top: ${fy * 100}%;`;
    }

    function clientToOverlay(clientX: number, clientY: number): { x: number; y: number } | null {
        if (!overlayEl) return null;
        const rect = overlayEl.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        return {
            x: (clientX - rect.left) / rect.width,
            y: (clientY - rect.top) / rect.height
        };
    }

    function hitPad(fx: number, fy: number): number | null {
        const hitR = 0.07;
        let best: number | null = null;
        let bestDist = hitR * hitR;
        for (let i = 0; i < pads.length; i++) {
            const pad = pads[i]!;
            const dx = pad.fx - fx;
            const dy = pad.fy - fy;
            const d = dx * dx + dy * dy;
            if (d <= bestDist) {
                bestDist = d;
                best = i;
            }
        }
        return best;
    }

    function onPadPointerDown(e: PointerEvent, padIndex: number) {
        if (!occupantByPad.has(padIndex)) return;
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        hoveredPad = null;
        dragFromPad = padIndex;
        const local = clientToOverlay(e.clientX, e.clientY);
        if (local) {
            dragX = local.x;
            dragY = local.y;
        }
    }

    function onPadPointerEnter(padIndex: number) {
        if (dragFromPad !== null) return;
        if (!occupantByPad.has(padIndex)) return;
        hoveredPad = padIndex;
    }

    function onPadPointerLeave(padIndex: number) {
        if (hoveredPad === padIndex) hoveredPad = null;
    }

    function onPadPointerMove(e: PointerEvent) {
        if (dragFromPad === null) return;
        const local = clientToOverlay(e.clientX, e.clientY);
        if (local) {
            dragX = local.x;
            dragY = local.y;
        }
    }

    function onPadPointerUp(e: PointerEvent) {
        if (dragFromPad === null) return;
        const from = dragFromPad;
        dragFromPad = null;
        try {
            (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        } catch {
            // already released
        }

        const local = clientToOverlay(e.clientX, e.clientY);
        if (!local) return;
        const to = hitPad(local.x, local.y);
        if (to === null || to === from) return;
        onSlotsChange(moveOrSwapSpawn(playerSlots, from, to));
    }

    const dragSlot = $derived(
        dragFromPad !== null ? (occupantByPad.get(dragFromPad) ?? null) : null
    );

    const tip = $derived.by(() => {
        if (dragFromPad !== null || hoveredPad === null) return null;
        const occupant = occupantByPad.get(hoveredPad);
        const pad = pads[hoveredPad];
        if (!occupant || !pad) return null;
        return {
            text: spawnPadTooltipText(occupant, matchMode),
            fx: pad.fx,
            fy: pad.fy,
            below: pad.fy < 0.12
        };
    });
</script>

<div class="spawn-preview" data-testid="arena-spawn-preview">
    <canvas class="terrain" width="480" height="360" bind:this={canvasEl} aria-hidden="true"></canvas>
    <div class="overlay" bind:this={overlayEl} role="presentation">
        {#each pads as pad, i (i)}
            {@const occupant = occupantByPad.get(i)}
            {@const dragging = dragFromPad === i}
            {@const tipText = occupant ? spawnPadTooltipText(occupant, matchMode) : null}
            <button
                type="button"
                class="pad"
                class:empty={!occupant}
                class:dragging
                style={padStyle(pad.fx, pad.fy)}
                data-testid="spawn-pad-{i}"
                aria-label={tipText
                    ? `Spawn ${i + 1}, ${tipText}`
                    : `Empty spawn ${i + 1}`}
                onpointerenter={() => onPadPointerEnter(i)}
                onpointerleave={() => onPadPointerLeave(i)}
                onpointerdown={e => onPadPointerDown(e, i)}
                onpointermove={onPadPointerMove}
                onpointerup={onPadPointerUp}
                onpointercancel={() => {
                    dragFromPad = null;
                    hoveredPad = null;
                }}
            >
                {#if occupant && !dragging}
                    <span
                        class="marker"
                        style="--slot-color: {getPlayerColor(occupant.slotIndex)}"
                        data-testid="spawn-occupant-{occupant.slotIndex}"
                    >
                        <span class="slot-num">{occupant.slotIndex + 1}</span>
                        {#if showTeams}
                            <span class="team-name">{teamLabel(occupant.teamId ?? occupant.slotIndex)}</span>
                        {/if}
                    </span>
                {:else if !occupant}
                    <span class="empty-ring" aria-hidden="true"></span>
                {/if}
            </button>
        {/each}

        {#if dragSlot && dragFromPad !== null}
            <div
                class="marker ghost"
                style="left: {dragX * 100}%; top: {dragY * 100}%; --slot-color: {getPlayerColor(
                    dragSlot.slotIndex
                )}"
                aria-hidden="true"
            >
                <span class="slot-num">{dragSlot.slotIndex + 1}</span>
                {#if showTeams}
                    <span class="team-name">{teamLabel(dragSlot.teamId ?? dragSlot.slotIndex)}</span>
                {/if}
            </div>
        {/if}

        {#if tip}
            <div
                class="pad-tooltip"
                class:below={tip.below}
                role="tooltip"
                data-testid="spawn-pad-tooltip"
                style="left: {tip.fx * 100}%; top: {tip.fy * 100}%;"
            >
                {tip.text}
            </div>
        {/if}
    </div>
    <p class="hint">Drag commanders onto spawn pads. Drop on another commander to swap.</p>
</div>

<style>
    .spawn-preview {
        position: relative;
        width: 100%;
        border-radius: 10px;
        overflow: hidden;
        border: 1px solid #33415c;
        background: #0b1220;
    }
    .terrain {
        display: block;
        width: 100%;
        height: auto;
        aspect-ratio: 4 / 3;
    }
    .overlay {
        position: absolute;
        inset: 0;
        touch-action: none;
    }
    .pad {
        position: absolute;
        width: 2.75rem;
        height: 2.75rem;
        margin: 0;
        padding: 0;
        border: none;
        background: transparent;
        transform: translate(-50%, -50%);
        cursor: grab;
        touch-action: none;
    }
    .pad.empty {
        cursor: default;
    }
    .pad.dragging {
        cursor: grabbing;
    }
    .pad:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: 2px;
        border-radius: 999px;
    }
    .marker {
        position: absolute;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.1rem;
        min-width: 2.35rem;
        min-height: 2.35rem;
        padding: 0.2rem 0.35rem;
        border-radius: 999px;
        background: color-mix(in srgb, var(--slot-color) 85%, #0b1220);
        border: 2px solid #f8fafc;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
        color: #f8fafc;
        font-size: 0.7rem;
        font-weight: 700;
        line-height: 1.1;
        pointer-events: none;
        user-select: none;
    }
    .marker.ghost {
        position: absolute;
        left: 0;
        top: 0;
        transform: translate(-50%, -50%);
        opacity: 0.92;
        z-index: 2;
        pointer-events: none;
    }
    .slot-num {
        font-variant-numeric: tabular-nums;
    }
    .team-name {
        font-size: 0.55rem;
        font-weight: 600;
        opacity: 0.95;
        white-space: nowrap;
    }
    .empty-ring {
        display: block;
        width: 1.6rem;
        height: 1.6rem;
        margin: 0 auto;
        border-radius: 999px;
        border: 2px dashed rgba(248, 250, 252, 0.45);
        background: rgba(15, 23, 42, 0.35);
        pointer-events: none;
    }
    .pad-tooltip {
        position: absolute;
        z-index: 3;
        transform: translate(-50%, calc(-100% - 0.45rem));
        padding: 0.35rem 0.5rem;
        border-radius: 6px;
        border: 1px solid #475569;
        background: rgba(15, 23, 42, 0.97);
        color: #f8fafc;
        font-size: 0.7rem;
        font-weight: 600;
        line-height: 1.2;
        white-space: nowrap;
        pointer-events: none;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
    }
    .pad-tooltip.below {
        transform: translate(-50%, 0.45rem);
    }
    .hint {
        margin: 0;
        padding: 0.45rem 0.65rem;
        font-size: 0.72rem;
        color: var(--text-secondary);
        background: rgba(15, 23, 42, 0.85);
        border-top: 1px solid #33415c;
    }
</style>

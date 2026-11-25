<script lang="ts">
    import { onMount } from 'svelte';
    import { PALETTE, colorName } from '#lib/game/constants.js';
    import type { ColorIndex } from '#lib/game/types.js';
    import { computePopoverPlacement } from './placePopover.js';
    import { setColorAtSlot } from './pegDraft.js';

    interface Props {
        positions: number;
        numColors: number;
        value: (ColorIndex | null)[];
        disabled?: boolean;
        busy?: boolean;
        testidPrefix?: string;
        onChange: (next: (ColorIndex | null)[]) => void;
    }

    let {
        positions,
        numColors,
        value,
        disabled = false,
        busy = false,
        testidPrefix = 'compose',
        onChange
    }: Props = $props();

    let openIndex = $state<number | null>(null);
    let rootEl = $state<HTMLDivElement | null>(null);
    let popoverEl = $state<HTMLDivElement | null>(null);
    let popoverStyle = $state('visibility:hidden');

    $effect(() => {
        if (disabled || busy) openIndex = null;
    });

    /** Place before first paint, then follow the slot if the layout shifts while open. */
    $effect(() => {
        if (openIndex === null) {
            popoverStyle = 'visibility:hidden';
            return;
        }
        const index = openIndex;
        let frame = 0;
        const follow = () => {
            placePopover(index);
            frame = requestAnimationFrame(follow);
        };
        follow();
        return () => cancelAnimationFrame(frame);
    });

    function placePopover(index: number) {
        if (!rootEl || !popoverEl) return;
        const slot = rootEl.querySelector<HTMLElement>(`[data-testid="${testidPrefix}-slot-${index}"]`);
        if (!slot) return;
        const next = computePopoverPlacement({
            slotRect: slot.getBoundingClientRect(),
            popRect: popoverEl.getBoundingClientRect(),
            viewport: { width: window.innerWidth, height: window.innerHeight }
        }).style;
        if (next !== popoverStyle) popoverStyle = next;
    }

    /** Re-clicking the open slot keeps the popover open; outside click or Escape closes it. */
    function openSlot(i: number) {
        if (disabled || busy) return;
        openIndex = i;
    }

    function pick(color: ColorIndex) {
        if (openIndex === null || disabled || busy) return;
        const slot = openIndex;
        onChange(setColorAtSlot(value, positions, slot, color));
        openIndex = null;
    }

    /**
     * Apply on pointerdown: a click needs down and up on the same element, so a re-render between
     * them (live game updates arrive several times a second) silently dropped picks.
     */
    function onSwatchPointerDown(e: PointerEvent, color: ColorIndex) {
        if (e.button !== 0) return;
        e.preventDefault();
        pick(color);
    }

    /** Keyboard activation (Enter/Space) arrives as a click with detail 0. */
    function onSwatchClick(e: MouseEvent, color: ColorIndex) {
        if (e.detail === 0) pick(color);
    }

    onMount(() => {
        function onPointerDown(e: PointerEvent) {
            if (!rootEl) return;
            const target = e.target as Node;
            if (rootEl.contains(target)) return;
            if (popoverEl?.contains(target)) return;
            openIndex = null;
        }
        function onKey(e: KeyboardEvent) {
            if (e.key === 'Escape') openIndex = null;
        }
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKey);
        };
    });
</script>

<div class="picker" bind:this={rootEl} data-testid={`${testidPrefix}-color-picker`}>
    <div class="row">
        {#each Array.from({ length: positions }, (_, i) => i) as i (i)}
            {@const peg = value[i] ?? null}
            <button
                type="button"
                class="slot"
                class:empty={peg === null}
                class:open={openIndex === i}
                style={peg === null ? undefined : `background:${PALETTE[peg]}`}
                disabled={disabled || busy}
                aria-haspopup="listbox"
                aria-expanded={openIndex === i}
                aria-label={`Position ${i + 1}: ${peg === null ? 'empty' : colorName(peg)}`}
                title={peg === null ? undefined : colorName(peg)}
                data-testid={`${testidPrefix}-slot-${i}`}
                onclick={() => openSlot(i)}
            ></button>
        {/each}
    </div>
</div>

{#if openIndex !== null}
    {@const peg = value[openIndex] ?? null}
    <div class="popover" bind:this={popoverEl} style={popoverStyle} role="listbox" aria-label="Colors">
        {#each Array.from({ length: numColors }, (_, c) => c) as c (c)}
            <button
                type="button"
                class="swatch"
                role="option"
                aria-selected={peg === c}
                style={`background:${PALETTE[c]}`}
                aria-label={colorName(c)}
                title={colorName(c)}
                data-testid={`palette-${c}`}
                onpointerdown={e => onSwatchPointerDown(e, c as ColorIndex)}
                onclick={e => onSwatchClick(e, c as ColorIndex)}
            ></button>
        {/each}
    </div>
{/if}

<style>
    .picker {
        position: relative;
    }
    .row {
        display: flex;
        gap: 0.4rem;
        flex-wrap: wrap;
        align-items: flex-start;
    }
    .slot,
    .swatch {
        touch-action: manipulation;
        width: 2rem;
        height: 2rem;
        border-radius: 999px;
        border: 2px solid rgb(148 163 184 / 0.45);
        cursor: pointer;
        padding: 0;
        flex-shrink: 0;
    }
    .slot:disabled,
    .swatch:disabled {
        cursor: not-allowed;
        opacity: 0.55;
    }
    .slot.empty {
        background: rgb(30 41 59 / 0.8);
    }
    .slot.open {
        outline: 2px solid var(--game-accent-500, #38bdf8);
        outline-offset: 2px;
    }
    .slot:focus-visible,
    .swatch:focus-visible {
        outline: 2px solid var(--game-accent-500, #38bdf8);
        outline-offset: 2px;
    }
    .popover {
        position: fixed;
        z-index: 80;
        display: flex;
        flex-direction: row;
        flex-wrap: nowrap;
        gap: 0.35rem;
        padding: 0.45rem;
        border-radius: 0.65rem;
        border: 1px solid rgb(148 163 184 / 0.35);
        background: rgb(15 23 42 / 0.96);
        box-shadow: 0 8px 24px rgb(0 0 0 / 0.35);
    }
</style>

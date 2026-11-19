<script lang="ts">
    import { onMount, tick } from 'svelte';
    import { PALETTE } from '#lib/game/constants.js';
    import type { ColorIndex } from '#lib/game/types.js';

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

    $effect(() => {
        if (openIndex === null) {
            popoverStyle = 'visibility:hidden';
            return;
        }
        const index = openIndex;
        popoverStyle = 'visibility:hidden;top:0;left:0';
        void tick().then(() => placePopover(index));
    });

    function placePopover(index: number) {
        if (!rootEl || !popoverEl) return;
        const slot = rootEl.querySelector<HTMLElement>(`[data-testid="${testidPrefix}-slot-${index}"]`);
        if (!slot) return;

        const gap = 6;
        const margin = 8;
        const slotRect = slot.getBoundingClientRect();
        const popRect = popoverEl.getBoundingClientRect();
        const spaceBelow = window.innerHeight - slotRect.bottom - gap - margin;
        const spaceAbove = slotRect.top - gap - margin;
        const placeAbove = spaceBelow < popRect.height && spaceAbove >= spaceBelow;

        let top = placeAbove ? slotRect.top - gap - popRect.height : slotRect.bottom + gap;
        let left = slotRect.left + slotRect.width / 2 - popRect.width / 2;

        left = Math.max(margin, Math.min(left, window.innerWidth - popRect.width - margin));
        top = Math.max(margin, Math.min(top, window.innerHeight - popRect.height - margin));

        popoverStyle = `top:${Math.round(top)}px;left:${Math.round(left)}px;visibility:visible`;
    }

    function toggle(i: number) {
        if (disabled || busy) return;
        openIndex = openIndex === i ? null : i;
    }

    function pick(color: ColorIndex) {
        if (openIndex === null || disabled || busy) return;
        const slot = openIndex;
        const next = Array.from({ length: positions }, (_, i) =>
            i === slot ? color : (value[i] ?? null)
        );
        onChange(next);
        openIndex = null;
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
        function onReposition() {
            if (openIndex !== null) placePopover(openIndex);
        }
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKey);
        window.addEventListener('resize', onReposition);
        window.addEventListener('scroll', onReposition, true);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKey);
            window.removeEventListener('resize', onReposition);
            window.removeEventListener('scroll', onReposition, true);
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
                aria-label={`Position ${i + 1}`}
                data-testid={`${testidPrefix}-slot-${i}`}
                onclick={() => toggle(i)}
            ></button>
        {/each}
    </div>
</div>

{#if openIndex !== null}
    {@const peg = value[openIndex] ?? null}
    <div
        class="popover"
        bind:this={popoverEl}
        style={popoverStyle}
        role="listbox"
        aria-label="Colors"
    >
        {#each Array.from({ length: numColors }, (_, c) => c) as c (c)}
            <button
                type="button"
                class="swatch"
                role="option"
                aria-selected={peg === c}
                style={`background:${PALETTE[c]}`}
                aria-label={`Color ${c}`}
                data-testid={`palette-${c}`}
                onclick={() => pick(c as ColorIndex)}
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

<script lang="ts">
    import { onMount } from 'svelte';
    import { PALETTE } from '$lib/game/constants';
    import type { ColorIndex } from '$lib/game/types';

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

    $effect(() => {
        if (disabled || busy) openIndex = null;
    });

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
            if (!rootEl.contains(e.target as Node)) openIndex = null;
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
            <div class="slot-wrap">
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
                {#if openIndex === i}
                    <div class="popover" role="listbox" aria-label="Colors">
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
            </div>
        {/each}
    </div>
</div>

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
    .slot-wrap {
        position: relative;
    }
    .slot,
    .swatch {
        width: 2rem;
        height: 2rem;
        border-radius: 999px;
        border: 2px solid rgb(148 163 184 / 0.45);
        cursor: pointer;
        padding: 0;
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
        position: absolute;
        top: calc(100% + 0.35rem);
        left: 50%;
        transform: translateX(-50%);
        z-index: 20;
        display: flex;
        gap: 0.35rem;
        flex-wrap: wrap;
        max-width: min(16rem, 70vw);
        padding: 0.45rem;
        border-radius: 0.65rem;
        border: 1px solid rgb(148 163 184 / 0.35);
        background: rgb(15 23 42 / 0.96);
        box-shadow: 0 8px 24px rgb(0 0 0 / 0.35);
    }
</style>

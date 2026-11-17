<script lang="ts">
    import { Button } from 'shared-ui';
    import { PALETTE } from '$lib/game/constants';
    import type { ColorIndex } from '$lib/game/types';

    interface Props {
        positions: number;
        numColors: number;
        disabled?: boolean;
        busy?: boolean;
        onSubmit: (pegs: ColorIndex[]) => void | Promise<void>;
    }

    let { positions, numColors, disabled = false, busy = false, onSubmit }: Props = $props();

    let pegs = $state<(ColorIndex | null)[]>([]);
    let selected = $state(0);

    $effect(() => {
        pegs = Array.from({ length: positions }, () => null);
        selected = 0;
    });

    const complete = $derived(pegs.length === positions && pegs.every(p => p !== null));

    function paint(slot: number, color: ColorIndex) {
        if (disabled || busy) return;
        pegs = pegs.map((p, i) => (i === slot ? color : p));
        selected = Math.min(slot + 1, positions - 1);
    }

    function pickColor(color: ColorIndex) {
        paint(selected, color);
    }

    async function submit() {
        if (!complete || disabled || busy) return;
        await onSubmit(pegs as ColorIndex[]);
        pegs = Array.from({ length: positions }, () => null);
        selected = 0;
    }
</script>

<div class="composer" data-testid="guess-composer">
    <div class="row">
        {#each pegs as peg, i (i)}
            <button
                type="button"
                class="slot"
                class:active={selected === i}
                class:empty={peg === null}
                style={peg === null ? undefined : `background:${PALETTE[peg]}`}
                disabled={disabled || busy}
                onclick={() => (selected = i)}
                data-testid={`compose-slot-${i}`}
                aria-label={`Position ${i + 1}`}
            ></button>
        {/each}
    </div>
    <div class="palette" role="listbox" aria-label="Colors">
        {#each Array.from({ length: numColors }, (_, i) => i) as c (c)}
            <button
                type="button"
                class="swatch"
                style={`background:${PALETTE[c]}`}
                disabled={disabled || busy}
                onclick={() => pickColor(c)}
                data-testid={`palette-${c}`}
                aria-label={`Color ${c}`}
            ></button>
        {/each}
    </div>
    <Button
        variant="primary"
        disabled={!complete || disabled || busy}
        onclick={submit}
        data-testid="submit-guess"
    >
        Submit
    </Button>
</div>

<style>
    .composer {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        padding: 0.75rem;
        border-top: 1px solid rgb(148 163 184 / 0.25);
    }
    .row,
    .palette {
        display: flex;
        gap: 0.4rem;
        flex-wrap: wrap;
    }
    .slot,
    .swatch {
        width: 2rem;
        height: 2rem;
        border-radius: 999px;
        border: 2px solid rgb(148 163 184 / 0.45);
        cursor: pointer;
    }
    .slot.active {
        outline: 2px solid var(--game-accent-500, #38bdf8);
        outline-offset: 2px;
    }
    .slot.empty {
        background: rgb(30 41 59 / 0.8);
    }
</style>

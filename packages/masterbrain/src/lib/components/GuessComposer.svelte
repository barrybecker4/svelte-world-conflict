<script lang="ts">
    import { Button } from 'shared-ui';
    import type { ColorIndex } from '$lib/game/types';
    import ColorSlotPicker from './ColorSlotPicker.svelte';

    interface Props {
        positions: number;
        numColors: number;
        disabled?: boolean;
        busy?: boolean;
        onSubmit: (pegs: ColorIndex[]) => void | Promise<void>;
    }

    let { positions, numColors, disabled = false, busy = false, onSubmit }: Props = $props();

    let pegs = $state<(ColorIndex | null)[]>([]);

    $effect(() => {
        pegs = Array.from({ length: positions }, () => null);
    });

    const complete = $derived(pegs.length === positions && pegs.every(p => p !== null));

    async function submit() {
        if (!complete || disabled || busy) return;
        await onSubmit(pegs as ColorIndex[]);
        pegs = Array.from({ length: positions }, () => null);
    }
</script>

<div class="composer" data-testid="guess-composer">
    <ColorSlotPicker
        {positions}
        {numColors}
        value={pegs}
        {disabled}
        {busy}
        testidPrefix="compose"
        onChange={v => (pegs = v)}
    />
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
</style>

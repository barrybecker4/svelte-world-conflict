<script lang="ts">
    import { Button } from 'shared-ui';
    import type { ColorIndex } from '#lib/game/types.js';
    import ColorSlotPicker from './ColorSlotPicker.svelte';

    interface Props {
        positions: number;
        numColors: number;
        pegs: (ColorIndex | null)[];
        disabled?: boolean;
        busy?: boolean;
        onPegsChange: (pegs: (ColorIndex | null)[]) => void;
        onSubmit: (pegs: ColorIndex[]) => void | Promise<void>;
    }

    let {
        positions,
        numColors,
        pegs,
        disabled = false,
        busy = false,
        onPegsChange,
        onSubmit
    }: Props = $props();

    const complete = $derived(
        pegs.length === positions && pegs.every(p => p !== null)
    );

    async function submit() {
        if (!complete || disabled || busy) return;
        await onSubmit(pegs as ColorIndex[]);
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
        onChange={onPegsChange}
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
        flex-shrink: 0;
        border-bottom: 1px solid rgb(148 163 184 / 0.25);
    }
</style>

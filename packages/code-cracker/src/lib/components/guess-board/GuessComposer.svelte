<script lang="ts">
    import { Button } from 'shared-ui';
    import type { ColorIndex } from '#lib/game/types.js';
    import ColorSlotPicker from '../color-picker/ColorSlotPicker.svelte';

    interface Props {
        positions: number;
        numColors: number;
        pegs: (ColorIndex | null)[];
        disabled?: boolean;
        busy?: boolean;
        /** Seconds until the pending guess is auto-scored; set while waiting for a score. */
        waitingSeconds?: number | null;
        onPegsChange: (pegs: (ColorIndex | null)[]) => void;
        onSubmit: (pegs: ColorIndex[]) => void | Promise<void>;
    }

    let {
        positions,
        numColors,
        pegs,
        disabled = false,
        busy = false,
        waitingSeconds = null,
        onPegsChange,
        onSubmit
    }: Props = $props();

    const complete = $derived(pegs.length === positions && pegs.every(p => p !== null));
    const waiting = $derived(waitingSeconds !== null);

    async function submit() {
        if (!complete || disabled || busy || waiting) return;
        await onSubmit(pegs as ColorIndex[]);
    }
</script>

<div class="composer" data-testid="guess-composer">
    <!-- Not gated on busy/waiting: the next guess can be built while any guess (even this one) is scored. -->
    <ColorSlotPicker {positions} {numColors} value={pegs} {disabled} testidPrefix="compose" onChange={onPegsChange} />
    <!-- Line is always reserved so the Submit button does not jump when a score is pending. -->
    <p class="waiting" role="status">
        {#if waiting}
            <span data-testid="score-countdown">
                Waiting for score…
                {#if (waitingSeconds ?? 0) > 0}auto-scores in {waitingSeconds}s{:else}scoring now{/if}
            </span>
        {/if}
    </p>
    <div class="submit-row">
        <Button
            variant="primary"
            disabled={!complete || disabled || busy || waiting}
            onclick={submit}
            data-testid="submit-guess"
        >
            Submit
        </Button>
    </div>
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
    .submit-row {
        align-self: flex-start;
    }
    .waiting {
        margin: 0;
        min-height: 1.3em;
        line-height: 1.3;
        font-size: 0.85rem;
        color: #fbbf24;
    }
</style>

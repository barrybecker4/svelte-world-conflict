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
        /** Show Validate when the room has Consistency check enabled. */
        consistencyCheck?: boolean;
        /** Scored guess count on this board (Validate needs at least one). */
        scoredGuessCount?: number;
        /** Coach line after Validate; cleared by parent on edit. */
        consistencyStatus?: string | null;
        onPegsChange: (pegs: (ColorIndex | null)[]) => void;
        onSubmit: (pegs: ColorIndex[]) => void | Promise<void>;
        onValidate?: () => void;
    }

    let {
        positions,
        numColors,
        pegs,
        disabled = false,
        busy = false,
        waitingSeconds = null,
        consistencyCheck = false,
        scoredGuessCount = 0,
        consistencyStatus = null,
        onPegsChange,
        onSubmit,
        onValidate
    }: Props = $props();

    const complete = $derived(pegs.length === positions && pegs.every(p => p !== null));
    const waiting = $derived(waitingSeconds !== null);
    const canSubmit = $derived(complete && !disabled && !busy && !waiting);
    const canValidate = $derived(canSubmit && scoredGuessCount >= 1);

    async function submit() {
        if (!canSubmit) return;
        await onSubmit(pegs as ColorIndex[]);
    }

    function validate() {
        if (!canValidate) return;
        onValidate?.();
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
        {#if consistencyCheck}
            <Button
                variant="ghost"
                disabled={!canValidate}
                onclick={validate}
                data-testid="validate-guess"
                title="If this were the Secret, which past scores would match?"
            >
                Validate
            </Button>
        {/if}
        <Button variant="primary" disabled={!canSubmit} onclick={submit} data-testid="submit-guess">
            Submit
        </Button>
    </div>
    {#if consistencyCheck}
        <p
            class="coach"
            class:conflict={consistencyStatus?.includes('conflict')}
            class:ok={consistencyStatus?.includes('Consistent')}
            role="status"
            data-testid="consistency-status"
        >
            {consistencyStatus ?? ''}
        </p>
    {/if}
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
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
    }
    .waiting {
        margin: 0;
        min-height: 1.3em;
        line-height: 1.3;
        font-size: 0.85rem;
        color: #fbbf24;
    }
    .coach {
        margin: 0;
        min-height: 1.3em;
        line-height: 1.3;
        font-size: 0.85rem;
        color: #94a3b8;
    }
    .coach.conflict {
        color: #f87171;
    }
    .coach.ok {
        color: #4ade80;
    }
</style>

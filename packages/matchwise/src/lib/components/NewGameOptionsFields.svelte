<script lang="ts">
    import { MetricTooltip } from 'shared-ui';
    import {
        DEFAULT_END_CONDITION,
        DEFAULT_FIRST_TO_N,
        DEFAULT_HINT_LEVEL,
        DEFAULT_TIMED_SECONDS,
        FIRST_TO_N_PRESETS,
        MAX_PLAYERS,
        MIN_PLAYERS,
        TIMED_SECONDS_PRESETS
    } from '#lib/game/constants.js';
    import type { EndCondition, FirstToNTarget, HintLevel, TimedSeconds } from '#lib/game/types.js';

    interface Props {
        maxPlayers: number;
        endCondition?: EndCondition;
        timedSeconds?: TimedSeconds;
        firstToN?: FirstToNTarget;
        hintLevel?: HintLevel;
    }

    let {
        maxPlayers = $bindable(),
        endCondition = $bindable(DEFAULT_END_CONDITION),
        timedSeconds = $bindable(DEFAULT_TIMED_SECONDS),
        firstToN = $bindable(DEFAULT_FIRST_TO_N),
        hintLevel = $bindable(DEFAULT_HINT_LEVEL)
    }: Props = $props();

    function timedLabel(secs: TimedSeconds): string {
        return `${secs / 60} min`;
    }
</script>

<label>
    Player seats (1–{MAX_PLAYERS})
    <input type="number" min={MIN_PLAYERS} max={MAX_PLAYERS} bind:value={maxPlayers} />
</label>

<label>
    How does the game end?
    <select bind:value={endCondition} data-testid="end-condition-select">
        <option value="classic">Classic (deck empty)</option>
        <option value="timed">Timed round</option>
        <option value="firstToN">First to N matches</option>
    </select>
</label>

{#if endCondition === 'timed'}
    <label>
        Round length
        <select bind:value={timedSeconds} data-testid="timed-seconds-select">
            {#each TIMED_SECONDS_PRESETS as secs (secs)}
                <option value={secs}>{timedLabel(secs)}</option>
            {/each}
        </select>
    </label>
{/if}

{#if endCondition === 'firstToN'}
    <label>
        First to
        <select bind:value={firstToN} data-testid="first-to-n-select">
            {#each FIRST_TO_N_PRESETS as n (n)}
                <option value={n}>{n} matches</option>
            {/each}
        </select>
    </label>
{/if}

<label>
    <MetricTooltip text="Shared teaching help for the whole table. Off for competitive play.">
        Hint level
    </MetricTooltip>
    <select bind:value={hintLevel} data-testid="hint-level-select">
        <option value="off">Off</option>
        <option value="pulse">Pulse (match exists)</option>
        <option value="nudge">Nudge (highlight after miss)</option>
        <option value="partial">Partial (2 of 3 cards)</option>
        <option value="reveal">Reveal (full list)</option>
    </select>
</label>

<style>
    label {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        font-size: 0.875rem;
    }

    input,
    select {
        padding: 0.5rem 0.65rem;
        border-radius: 0.5rem;
        border: 1px solid var(--color-border, #3a4556);
        background: var(--bg-page, #1b222c);
        color: #fafafa;
    }
</style>

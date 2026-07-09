<script lang="ts">
    import { MetricTooltip } from 'shared-ui';
    import { MAX_PLAYERS, MIN_PLAYERS, DEFAULT_SHOW_TRIADS } from '$lib/game/constants';

    interface Props {
        maxPlayers: number;
        showTriads?: boolean;
    }

    let { maxPlayers = $bindable(), showTriads = $bindable(DEFAULT_SHOW_TRIADS) }: Props = $props();
</script>

<label>
    Player seats (1–{MAX_PLAYERS})
    <input type="number" min={MIN_PLAYERS} max={MAX_PLAYERS} bind:value={maxPlayers} />
</label>

<label class="checkbox-row">
    <input type="checkbox" bind:checked={showTriads} data-testid="show-triads-checkbox" />
    <MetricTooltip text="List valid matches on the board in a help dialog">
        Option to show triples
    </MetricTooltip>
</label>

<style>
    label {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        font-size: 0.875rem;
    }

    input {
        padding: 0.5rem 0.65rem;
        border-radius: 0.5rem;
        border: 1px solid var(--color-border, #3a4556);
        background: var(--bg-page, #1b222c);
        color: #fafafa;
    }

    .checkbox-row {
        flex-direction: row;
        align-items: flex-start;
        gap: 0.5rem;
        cursor: pointer;
    }

    .checkbox-row input {
        margin-top: 0.15rem;
        flex-shrink: 0;
    }
</style>

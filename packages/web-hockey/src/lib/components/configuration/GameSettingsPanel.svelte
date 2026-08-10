<script lang="ts">
    import { WEB_HOCKEY_CONSTANTS, type ScoreToOption } from '$lib/game/constants/gameConstants';

    interface Props {
        tableSize: number;
        scoreTo: ScoreToOption;
        onTableSizeChange: (v: number) => void;
        onScoreToChange: (v: ScoreToOption) => void;
    }

    let { tableSize, scoreTo, onTableSizeChange, onScoreToChange }: Props = $props();

    const shapeLabel = $derived(
        tableSize === 2
            ? 'Rectangle'
            : tableSize === 4
              ? 'Square'
              : tableSize === 5
                ? 'Pentagon'
                : 'Hexagon'
    );
</script>

<div class="settings-panel">
    <div class="setting-row">
        <label class="setting-label-group" for="table-size">
            <span class="setting-label">Players / table</span>
            <span class="setting-value">{tableSize} · {shapeLabel}</span>
        </label>
        <input
            type="range"
            id="table-size"
            min={WEB_HOCKEY_CONSTANTS.MIN_PLAYERS}
            max={WEB_HOCKEY_CONSTANTS.MAX_PLAYERS}
            step="1"
            value={tableSize}
            oninput={e => onTableSizeChange(Number((e.target as HTMLInputElement).value))}
            class="game-slider"
            data-testid="table-size-slider"
            aria-label="Number of players"
        />
    </div>

    <div class="setting-row">
        <span class="setting-label">First to</span>
        <div class="score-options" role="group" aria-label="Score to win">
            {#each WEB_HOCKEY_CONSTANTS.SCORE_TO_OPTIONS as n (n)}
                <button
                    type="button"
                    class="score-btn"
                    class:active={scoreTo === n}
                    data-testid="score-to-{n}"
                    onclick={() => onScoreToChange(n)}
                >
                    {n}
                </button>
            {/each}
        </div>
    </div>
</div>

<style>
    .settings-panel {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }
    .setting-row {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }
    .setting-label-group {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
    }
    .setting-label {
        font-size: 0.875rem;
        color: var(--color-text-secondary, #94a3b8);
    }
    .setting-value {
        font-size: 0.875rem;
        font-weight: 600;
        color: var(--color-text-primary, #e2e8f0);
    }
    .game-slider {
        width: 100%;
    }
    .score-options {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
    }
    .score-btn {
        min-width: 2.5rem;
        padding: 0.4rem 0.75rem;
        border-radius: 0.375rem;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background: rgba(15, 23, 42, 0.6);
        color: #e2e8f0;
        cursor: pointer;
    }
    .score-btn.active {
        border-color: #2dd4bf;
        background: rgba(45, 212, 191, 0.2);
    }
</style>

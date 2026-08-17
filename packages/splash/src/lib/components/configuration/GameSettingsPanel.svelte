<script lang="ts">
    import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';

    interface Props {
        matchMinutes: number;
        onMatchMinutesChange: (v: number) => void;
    }

    let { matchMinutes, onMatchMinutesChange }: Props = $props();

    const cfg = SPLASH_CONSTANTS.CONFIG.MATCH_MINUTES;
</script>

<div class="settings-panel">
    <div class="setting-row">
        <label for="match-time">Match time</label>
        <input
            id="match-time"
            type="range"
            min={cfg.min}
            max={cfg.max}
            step={cfg.step}
            value={matchMinutes}
            oninput={e => onMatchMinutesChange(Number((e.target as HTMLInputElement).value))}
            data-testid="match-time-slider"
        />
        <span>{matchMinutes} min</span>
    </div>
</div>

<style>
    .settings-panel {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .setting-row {
        display: grid;
        grid-template-columns: 6.5rem 1fr 3.5rem;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.85rem;
        color: var(--text-secondary);
    }
    input[type='range'] {
        accent-color: var(--game-accent);
    }
    span {
        text-align: right;
        color: var(--game-accent);
        font-variant-numeric: tabular-nums;
    }
</style>

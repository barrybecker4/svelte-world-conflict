<script lang="ts">
    import { END_YEAR_OPTIONS } from '$lib/game/constants';

    interface Props {
        baseTimeRate: number;
        onBaseTimeRateChange: (rate: number) => void;
        endYear: number | null;
        onEndYearChange: (year: number | null) => void;
    }

    let { baseTimeRate, onBaseTimeRateChange, endYear, onEndYearChange }: Props = $props();

    const currentYear = new Date().getFullYear();
    const availableEndYears = $derived([...END_YEAR_OPTIONS].filter((y) => y >= currentYear));
</script>

<section class="game-settings-section">
    <h2>Game Settings</h2>
    <div class="form-group">
        <label for="baseTimeRate">Time Rate (game-days per second)</label>
        <input
            id="baseTimeRate"
            type="number"
            value={baseTimeRate}
            oninput={(e) => onBaseTimeRateChange(parseFloat(e.currentTarget.value))}
            min="1"
            max="10"
            class="input"
        />
    </div>
    <div class="form-group">
        <label for="endYear">End Year</label>
        <select
            id="endYear"
            class="input"
            value={endYear ?? ''}
            onchange={(e) => {
                const v = e.currentTarget.value;
                onEndYearChange(v === '' ? null : parseInt(v, 10));
            }}
        >
            <option value="">Unlimited</option>
            {#each availableEndYears as year}
                <option value={year}>{year}</option>
            {/each}
        </select>
    </div>
</section>

<style>
    section {
        margin-bottom: 2rem;
    }

    .form-group {
        margin-bottom: 1rem;
    }

    label {
        display: block;
        margin-bottom: 0.5rem;
        font-size: 0.9rem;
        color: #9ca3af;
    }

    .input {
        width: 100%;
        padding: 0.75rem;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid #4b5563;
        border-radius: 8px;
        color: #e5e7eb;
        font-size: 1rem;
    }

    .input:focus {
        outline: none;
        border-color: #a855f7;
    }

    select.input {
        cursor: pointer;
    }

    h2 {
        margin: 0 0 1rem;
        font-size: 1rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }
</style>

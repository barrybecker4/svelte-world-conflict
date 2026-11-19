<script lang="ts">
    import {
        END_YEAR_OPTIONS,
        MAX_MAX_TIME_RATE,
        MIN_MAX_TIME_RATE,
        MAX_TIME_RATE_STEP,
        POLICY_VOTE_TIMEOUT_MS_MAX,
        POLICY_VOTE_TIMEOUT_MS_MIN,
        POLICY_VOTE_TIMEOUT_MS_STEP
    } from '#lib/game/constants/index.js';
    import {
        POLICY_SCENARIO_IDS,
        POLICY_SCENARIO_LABELS,
        type PolicyScenarioId
    } from '#lib/game/policy/policyScenarios/index.js';
    import { MetricTooltip } from 'shared-ui';

    interface Props {
        maxTimeRate: number;
        onMaxTimeRateChange: (rate: number) => void;
        baseTimeRate: number;
        onBaseTimeRateChange: (rate: number) => void;
        endYear: number | null;
        onEndYearChange: (year: number | null) => void;
        policyScenario?: PolicyScenarioId;
        onPolicyScenarioChange: (scenario?: PolicyScenarioId) => void;
        policyVoteTimeoutMs: number;
        onPolicyVoteTimeoutMsChange: (ms: number) => void;
        showHeading?: boolean;
    }

    let {
        maxTimeRate,
        onMaxTimeRateChange,
        baseTimeRate,
        onBaseTimeRateChange,
        endYear,
        onEndYearChange,
        policyScenario,
        onPolicyScenarioChange,
        policyVoteTimeoutMs,
        onPolicyVoteTimeoutMsChange,
        showHeading = true
    }: Props = $props();

    function formatPolicyTimeout(ms: number): string {
        if (ms === 0) return 'No vote';
        const s = ms / 1000;
        if (s < 60) return `${s}s`;
        const m = Math.floor(s / 60);
        const sec = s % 60;
        return sec === 0 ? `${m}m` : `${m}m ${sec}s`;
    }
</script>

<section class="game-settings-section">
    {#if showHeading}
        <h2>Game Settings</h2>
    {/if}
    <div class="form-row form-row-slider">
        <label for="maxTimeRate">
            <MetricTooltip
                text="Maximum game-days per real second that human players can request in the time rate slider. Initial time rate is set separately below."
                >Max Time Rate (game-days/sec)</MetricTooltip
            >
        </label>
        <div class="slider-wrap">
            <input
                id="maxTimeRate"
                type="range"
                min={MIN_MAX_TIME_RATE}
                max={MAX_MAX_TIME_RATE}
                step={MAX_TIME_RATE_STEP}
                value={maxTimeRate}
                oninput={e => onMaxTimeRateChange(parseInt(e.currentTarget.value, 10))}
                class="slider"
            />
            <span class="slider-value" aria-live="polite">{maxTimeRate}</span>
        </div>
    </div>
    <div class="form-row form-row-slider">
        <label for="baseTimeRate">
            <MetricTooltip
                text="The initial rate that time passes in the game. Players can adjust this by moving a time rate slider in the game. The actual rate will be an average of players' preferences."
                >Time Rate (game-days/sec)</MetricTooltip
            >
        </label>
        <div class="slider-wrap">
            <input
                id="baseTimeRate"
                type="range"
                min="0"
                max="10"
                step="0.1"
                value={baseTimeRate}
                oninput={e => onBaseTimeRateChange(Math.round(parseFloat(e.currentTarget.value) * 10) / 10)}
                class="slider"
            />
            <span class="slider-value" aria-live="polite">{baseTimeRate.toFixed(1)}</span>
        </div>
    </div>
    <div class="form-row form-row-slider">
        <label for="policyVoteTimeout">
            <MetricTooltip
                text="Setting this to 0 means players will not have a chance to vote on policies; decisions are resolved immediately by random outcome."
                >Policy decision expiry</MetricTooltip
            >
        </label>
        <div class="slider-wrap">
            <input
                id="policyVoteTimeout"
                type="range"
                min={POLICY_VOTE_TIMEOUT_MS_MIN}
                max={POLICY_VOTE_TIMEOUT_MS_MAX}
                step={POLICY_VOTE_TIMEOUT_MS_STEP}
                value={policyVoteTimeoutMs}
                oninput={e => onPolicyVoteTimeoutMsChange(parseInt(e.currentTarget.value, 10))}
                class="slider"
            />
            <span class="slider-value" aria-live="polite">{formatPolicyTimeout(policyVoteTimeoutMs)}</span>
        </div>
    </div>
    <div class="form-row">
        <label for="policyScenario">
            <MetricTooltip
                text="Preset policy world. None keeps normal player voting; preset scenarios auto-resolve questions where scenario axes are defined."
                >Policy Scenario</MetricTooltip
            >
        </label>
        <select
            id="policyScenario"
            class="input"
            value={policyScenario ?? ''}
            onchange={e => {
                const v = e.currentTarget.value;
                onPolicyScenarioChange(v === '' ? undefined : (v as PolicyScenarioId));
            }}
        >
            <option value="">None (player votes)</option>
            {#each POLICY_SCENARIO_IDS as scenarioId}
                <option value={scenarioId}>{POLICY_SCENARIO_LABELS[scenarioId]}</option>
            {/each}
        </select>
    </div>
    <div class="form-row">
        <label for="endYear">
            <MetricTooltip
                text="The game will end in the year specified or when the singularity is reached, whichever comes first."
                >End Year</MetricTooltip
            >
        </label>
        <select
            id="endYear"
            class="input"
            value={endYear ?? ''}
            onchange={e => {
                const v = e.currentTarget.value;
                onEndYearChange(v === '' ? null : parseInt(v, 10));
            }}
        >
            <option value="">Unlimited</option>
            {#each END_YEAR_OPTIONS as year}
                <option value={year}>{year}</option>
            {/each}
        </select>
    </div>
</section>

<style>
    section {
        margin-bottom: 0.75rem;
    }

    .form-row {
        display: grid;
        grid-template-columns: 180px 1fr;
        gap: 0.5rem 0.75rem;
        align-items: center;
        margin-bottom: 0.5rem;
    }

    .form-row-slider {
        align-items: center;
    }

    .slider-wrap {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        min-width: 0;
    }

    .slider {
        flex: 1;
        min-width: 80px;
        height: 6px;
        -webkit-appearance: none;
        appearance: none;
        background: rgba(0, 0, 0, 0.3);
        border-radius: 3px;
        outline: none;
    }

    .slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: #a855f7;
        cursor: pointer;
        border: 2px solid rgba(0, 0, 0, 0.3);
    }

    .slider::-moz-range-thumb {
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: #a855f7;
        cursor: pointer;
        border: 2px solid rgba(0, 0, 0, 0.3);
    }

    .slider-value {
        font-size: 0.9rem;
        color: #e5e7eb;
        min-width: 2.5rem;
        text-align: right;
    }

    label {
        font-size: 0.85rem;
        color: #9ca3af;
    }

    .input {
        width: 100%;
        min-width: 0;
        padding: 0.4rem 0.5rem;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid #4b5563;
        border-radius: 6px;
        color: #e5e7eb;
        font-size: 0.9rem;
    }

    .input:focus {
        outline: none;
        border-color: #a855f7;
    }

    select.input {
        cursor: pointer;
    }

    h2 {
        margin: 0 0 0.5rem;
        font-size: 0.85rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }
</style>

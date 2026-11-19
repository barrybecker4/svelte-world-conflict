<script lang="ts">
    import {
        BLACK_SWAN_MULTIPLIER_MAX,
        BLACK_SWAN_MULTIPLIER_MIN,
        BLACK_SWAN_MULTIPLIER_STEP,
        BTC_PASSIVE_ADOPTION_DAILY_K_MAX,
        BTC_PASSIVE_ADOPTION_DAILY_K_MIN,
        BTC_PASSIVE_ADOPTION_DAILY_K_STEP,
        INFLATION_VOLATILITY_MULTIPLIER_MAX,
        INFLATION_VOLATILITY_MULTIPLIER_MIN,
        INFLATION_VOLATILITY_MULTIPLIER_STEP,
        NEGATIVE_OUTCOME_BIAS_MAX,
        NEGATIVE_OUTCOME_BIAS_MIN,
        NEGATIVE_OUTCOME_BIAS_STEP
    } from '#lib/game/constants/index.js';
    import { MetricTooltip } from 'shared-ui';

    interface Props {
        blackSwanMultiplier: number;
        onBlackSwanMultiplierChange: (v: number) => void;
        inflationVolatilityMultiplier: number;
        onInflationVolatilityMultiplierChange: (v: number) => void;
        btcPassiveAdoptionDailyK: number;
        onBtcPassiveAdoptionDailyKChange: (v: number) => void;
        negativeOutcomeBias: number;
        onNegativeOutcomeBiasChange: (v: number) => void;
        showHeading?: boolean;
    }

    let {
        blackSwanMultiplier,
        onBlackSwanMultiplierChange,
        inflationVolatilityMultiplier,
        onInflationVolatilityMultiplierChange,
        btcPassiveAdoptionDailyK,
        onBtcPassiveAdoptionDailyKChange,
        negativeOutcomeBias,
        onNegativeOutcomeBiasChange,
        showHeading = true
    }: Props = $props();

    function roundK(v: number): number {
        return Math.round(v / BTC_PASSIVE_ADOPTION_DAILY_K_STEP) * BTC_PASSIVE_ADOPTION_DAILY_K_STEP;
    }
</script>

<section class="scenario-section">
    {#if showHeading}
        <h2>Scenario</h2>
    {/if}
    <div class="form-row form-row-slider">
        <label for="blackSwanMult">
            <MetricTooltip
                text="Scales how often black swan events are rolled. 0 disables them; 1 is default; 2 doubles frequency."
            >
                Black swan frequency
            </MetricTooltip>
        </label>
        <div class="slider-wrap">
            <input
                id="blackSwanMult"
                type="range"
                min={BLACK_SWAN_MULTIPLIER_MIN}
                max={BLACK_SWAN_MULTIPLIER_MAX}
                step={BLACK_SWAN_MULTIPLIER_STEP}
                value={blackSwanMultiplier}
                oninput={e => onBlackSwanMultiplierChange(parseFloat(e.currentTarget.value))}
                class="slider"
            />
            <span class="slider-value" aria-live="polite">{blackSwanMultiplier.toFixed(2)}×</span>
        </div>
    </div>
    <div class="form-row form-row-slider">
        <label for="negativeOutcomeBias">
            <MetricTooltip
                text="Multiplies probability for dystopian / severe negative world events in the cascade catalog (and related cascade links). 1 is default; below 1 makes them rarer, above 1 more common."
                >Negative outcome bias</MetricTooltip
            >
        </label>
        <div class="slider-wrap">
            <input
                id="negativeOutcomeBias"
                type="range"
                min={NEGATIVE_OUTCOME_BIAS_MIN}
                max={NEGATIVE_OUTCOME_BIAS_MAX}
                step={NEGATIVE_OUTCOME_BIAS_STEP}
                value={negativeOutcomeBias}
                oninput={e => onNegativeOutcomeBiasChange(Math.round(parseFloat(e.currentTarget.value) * 10) / 10)}
                class="slider"
            />
            <span class="slider-value" aria-live="polite">{negativeOutcomeBias.toFixed(1)}×</span>
        </div>
    </div>
    <div class="form-row form-row-slider">
        <label for="inflationVol">
            <MetricTooltip
                text="Scales random month-to-month noise in inflation targets under fiat and transitional money. Does not change inflation caps."
            >
                Inflation volatility
            </MetricTooltip>
        </label>
        <div class="slider-wrap">
            <input
                id="inflationVol"
                type="range"
                min={INFLATION_VOLATILITY_MULTIPLIER_MIN}
                max={INFLATION_VOLATILITY_MULTIPLIER_MAX}
                step={INFLATION_VOLATILITY_MULTIPLIER_STEP}
                value={inflationVolatilityMultiplier}
                oninput={e => onInflationVolatilityMultiplierChange(parseFloat(e.currentTarget.value))}
                class="slider"
            />
            <span class="slider-value" aria-live="polite">{inflationVolatilityMultiplier.toFixed(2)}×</span>
        </div>
    </div>
    <div class="form-row form-row-slider">
        <label for="btcAdoptK">
            <MetricTooltip
                text="Baseline daily speed of passive Bitcoin adoption (logistic growth) when players are not driving demand. Higher means faster world adoption in the background."
            >
                Passive BTC adoption
            </MetricTooltip>
        </label>
        <div class="slider-wrap">
            <input
                id="btcAdoptK"
                type="range"
                min={BTC_PASSIVE_ADOPTION_DAILY_K_MIN}
                max={BTC_PASSIVE_ADOPTION_DAILY_K_MAX}
                step={BTC_PASSIVE_ADOPTION_DAILY_K_STEP}
                value={btcPassiveAdoptionDailyK}
                oninput={e => onBtcPassiveAdoptionDailyKChange(roundK(parseFloat(e.currentTarget.value)))}
                class="slider"
            />
            <span class="slider-value" aria-live="polite">{btcPassiveAdoptionDailyK.toFixed(5)}</span>
        </div>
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
        min-width: 3.5rem;
        text-align: right;
    }

    label {
        font-size: 0.85rem;
        color: #9ca3af;
    }

    h2 {
        margin: 0 0 0.5rem;
        font-size: 0.85rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }
</style>

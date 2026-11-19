<script lang="ts">
    import { MetricTooltip, CurrencyAmount } from 'shared-ui';
    import { CorporateCalculator } from '#lib/game/company/CorporateCalculator.js';
    import { INDUSTRIES } from '#lib/game/constants/index.js';
    import type { Industry, MacroState } from '#lib/game/types.js';
    import { formatLargeCurrency } from '#lib/utils/currencyFormatting.js';
    import { CurrencyDisplay, type CurrencyMode } from '#lib/game/utils/currencyDisplay.js';

    interface Props {
        macro: MacroState;
        mode: CurrencyMode;
        tooltipText: string;
    }

    let { macro, mode, tooltipText }: Props = $props();

    /** Matches `formatLargeCurrency` / `formatCompactNumber` tiers (M+), including ₿ when TAM is shown in BTC. */
    function tamTooltipScaleAmount(tam: number, m: MacroState, displayMode: CurrencyMode): number {
        if (m.monetaryStandard === 'bitcoin') return tam;
        if (displayMode === 'bitcoin') {
            const btcPrice = new CurrencyDisplay('bitcoin').getBtcPrice(m);
            return btcPrice > 0 ? tam / btcPrice : 0;
        }
        return tam;
    }
</script>

<div class="game-panel p-4">
    <h3 class="mb-2 flex items-center gap-2 text-lg font-semibold">
        Total Addressable Market (TAM) by Industry
        <MetricTooltip text={tooltipText} />
    </h3>
    <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
        {#each Object.entries(INDUSTRIES) as [industryKey, config]}
            {@const industry = industryKey as Industry}
            {@const tam = CorporateCalculator.calculateCurrentTAM(industry, macro)}
            {@const tamScale = tamTooltipScaleAmount(tam, macro, mode)}
            <div>
                <div class="text-xs text-gray-400">{config.name}</div>
                <div class="text-base font-semibold">
                    <CurrencyAmount
                        value={formatLargeCurrency(tam, macro, mode)}
                        scaleAmount={tamScale}
                        scaleTooltipMode="compact"
                    />
                </div>
            </div>
        {/each}
    </div>
</div>

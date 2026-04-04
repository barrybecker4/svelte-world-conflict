<script lang="ts">
    import { MetricTooltip, CurrencyAmount } from 'shared-ui';
    import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
    import { INDUSTRIES } from '$lib/game/constants';
    import type { Industry, MacroState } from '$lib/game/types';
    import { formatLargeCurrency } from '$lib/utils/currencyFormatting';
    import { CurrencyDisplay, type CurrencyMode } from '$lib/game/utils/currencyDisplay';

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
    <h3 class="text-lg font-semibold mb-2 flex items-center gap-2">
        Total Addressable Market (TAM) by Industry
        <MetricTooltip text={tooltipText} />
    </h3>
    <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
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

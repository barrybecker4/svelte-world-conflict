<script lang="ts">
    import { MetricTooltip } from 'shared-ui';
    import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
    import { INDUSTRIES } from '$lib/game/constants';
    import type { Industry, MacroState } from '$lib/game/types';
    import { formatLargeCurrency } from '$lib/utils/currencyFormatting';
    import type { CurrencyMode } from '$lib/game/utils/currencyDisplay';

    interface Props {
        macro: MacroState;
        mode: CurrencyMode;
        tooltipText: string;
    }

    let { macro, mode, tooltipText }: Props = $props();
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
            <div>
                <div class="text-xs text-gray-400">{config.name}</div>
                <div class="text-base font-semibold">{formatLargeCurrency(tam, macro, mode)}</div>
            </div>
        {/each}
    </div>
</div>

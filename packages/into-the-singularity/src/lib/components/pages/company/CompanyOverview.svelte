<script lang="ts">
    import type { Company } from '$lib/game/types';
    import { INDUSTRIES, LOCATIONS } from '$lib/game/constants';
    import MetricTooltip from '$lib/components/MetricTooltip.svelte';

    interface Props {
        selectedCompany: Company;
        isEditable: boolean;
    }

    let { selectedCompany, isEditable }: Props = $props();
</script>

<div class="game-panel p-6">
    <div class="flex items-center justify-between mb-4">
        <h2 class="text-2xl font-bold">
            Company Overview
            {#if selectedCompany.status === 'bankrupt'}
                <span class="text-red-400">(Bankrupt)</span>
            {/if}
        </h2>
        {#if !isEditable}
            <span class="text-sm text-gray-400">Read Only</span>
        {/if}
    </div>
    <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div>
            <div class="text-sm text-gray-400">Company Name</div>
            <div class="text-lg font-semibold">{selectedCompany.name}</div>
        </div>
        <div>
            <div class="text-sm text-gray-400">Industry</div>
            <div class="text-lg font-semibold">{INDUSTRIES[selectedCompany.industry]?.name || selectedCompany.industry}</div>
        </div>
        <div>
            <div class="text-sm text-gray-400">Location</div>
            <div class="text-lg font-semibold">{LOCATIONS[selectedCompany.location]?.name || selectedCompany.location}</div>
        </div>
        <div>
            <div class="text-sm text-gray-400 flex items-center">
                Market Share
                <MetricTooltip text="Your company's percentage share of the total market in your industry. Updated weekly and influenced by product quality, brand strength, revenue growth, and other performance factors. Higher market share typically leads to more revenue and competitive advantage." />
            </div>
            <div class="text-lg font-semibold">{selectedCompany.marketShare.toFixed(3)}%</div>
        </div>
        <div>
            <div class="text-sm text-gray-400 flex items-center">
                Product Quality
                <MetricTooltip text="A measure of your product's quality on a scale of 0-100. Higher quality improves customer satisfaction, brand strength, and can increase revenue." />
            </div>
            <div class="text-lg font-semibold">{selectedCompany.productQuality.toFixed(1)}/100</div>
            <div class="w-full bg-gray-700 rounded-full h-2 mt-2">
                <div class="bg-blue-500 h-2 rounded-full" style="width: {selectedCompany.productQuality}%"></div>
            </div>
        </div>
        <div>
            <div class="text-sm text-gray-400 flex items-center">
                Brand Strength
                <MetricTooltip text="The strength of your company's brand on a scale of 0-100. Strong brands command premium prices and customer loyalty, improving revenue and market position." />
            </div>
            <div class="text-lg font-semibold">{selectedCompany.brandStrength.toFixed(1)}/100</div>
            <div class="w-full bg-gray-700 rounded-full h-2 mt-2">
                <div class="bg-purple-500 h-2 rounded-full" style="width: {selectedCompany.brandStrength}%"></div>
            </div>
        </div>
    </div>
</div>

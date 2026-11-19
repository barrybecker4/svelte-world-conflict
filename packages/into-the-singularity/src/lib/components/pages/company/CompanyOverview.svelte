<script lang="ts">
    import type { Company } from '#lib/game/types.js';
    import { AI_STANCE_LABELS, INDUSTRIES, LOCATIONS, normalizeAiStance } from '#lib/game/constants/index.js';
    import { MetricTooltip, ComparisonValueTooltip } from 'shared-ui';
    import {
        sortCompaniesForComparison,
        comparisonRowsIndustry,
        comparisonRowsLocation,
        comparisonRowsMarketShare,
        comparisonRowsProductQuality,
        comparisonRowsBrandStrength,
        comparisonRowsAiStance,
        comparisonRowsAiDifficulty
    } from '#lib/client/companyComparisonRows.js';
    import { getAiDifficultyDisplayValue } from '#lib/game/ai/shared/aiDifficultyDisplay.js';

    interface Props {
        selectedCompany: Company;
        isEditable: boolean;
        acquirerName?: string | null;
        allCompanies?: Company[];
        viewerFounderId?: string | null;
    }

    let {
        selectedCompany,
        isEditable,
        acquirerName = null,
        allCompanies = undefined,
        viewerFounderId = null
    }: Props = $props();

    const showComparison = $derived((allCompanies?.length ?? 0) > 1);
    const sorted = $derived(sortCompaniesForComparison(allCompanies ?? [], viewerFounderId ?? null));
</script>

<div class="game-panel p-4">
    <div class="mb-2 flex items-center justify-between">
        <h2 class="text-xl font-bold">
            Company Overview
            {#if selectedCompany.status === 'bankrupt'}
                <span class="text-red-400">(Bankrupt)</span>
            {:else if selectedCompany.status === 'acquired' && acquirerName}
                <span class="text-amber-400">(acquired by {acquirerName})</span>
            {/if}
        </h2>
        {#if !isEditable}
            <span class="text-xs text-gray-400">Read Only</span>
        {/if}
    </div>
    <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div>
            <div class="text-xs text-gray-400">Company Name</div>
            <div class="text-base font-semibold">{selectedCompany.name}</div>
        </div>
        <div>
            <div class="text-xs text-gray-400">Industry</div>
            {#if showComparison}
                <ComparisonValueTooltip title="Industry" rows={comparisonRowsIndustry(sorted, viewerFounderId)}>
                    <span class="text-base font-semibold">
                        {INDUSTRIES[selectedCompany.industry]?.name || selectedCompany.industry}
                    </span>
                </ComparisonValueTooltip>
            {:else}
                <div class="text-base font-semibold">
                    {INDUSTRIES[selectedCompany.industry]?.name || selectedCompany.industry}
                </div>
            {/if}
        </div>
        <div>
            <div class="text-xs text-gray-400">Location</div>
            {#if showComparison}
                <ComparisonValueTooltip title="Location" rows={comparisonRowsLocation(sorted, viewerFounderId)}>
                    <span class="text-base font-semibold">
                        {LOCATIONS[selectedCompany.location]?.name || selectedCompany.location}
                    </span>
                </ComparisonValueTooltip>
            {:else}
                <div class="text-base font-semibold">
                    {LOCATIONS[selectedCompany.location]?.name || selectedCompany.location}
                </div>
            {/if}
        </div>
        {#if selectedCompany.isAI}
            <div>
                <div class="text-xs text-gray-400">AI stance</div>
                {#if showComparison}
                    <ComparisonValueTooltip title="AI stance" rows={comparisonRowsAiStance(sorted, viewerFounderId)}>
                        <span class="text-base font-semibold">
                            {AI_STANCE_LABELS[normalizeAiStance(selectedCompany.aiStance)]}
                        </span>
                    </ComparisonValueTooltip>
                {:else}
                    <div class="text-base font-semibold">
                        {AI_STANCE_LABELS[normalizeAiStance(selectedCompany.aiStance)]}
                    </div>
                {/if}
            </div>
            <div>
                <div class="text-xs text-gray-400">AI difficulty</div>
                {#if showComparison}
                    <ComparisonValueTooltip
                        title="AI difficulty"
                        rows={comparisonRowsAiDifficulty(sorted, viewerFounderId)}
                    >
                        <span class="text-base font-semibold">{getAiDifficultyDisplayValue(selectedCompany)}</span>
                    </ComparisonValueTooltip>
                {:else}
                    <div class="text-base font-semibold">{getAiDifficultyDisplayValue(selectedCompany)}</div>
                {/if}
            </div>
        {/if}
        <div>
            <div class="flex items-center text-xs text-gray-400">
                Market Share
                <MetricTooltip
                    text="Your company's percentage share of the total market in your industry. Updated weekly and influenced by product quality, brand strength, revenue growth, and other performance factors. Higher market share typically leads to more revenue and competitive advantage."
                />
            </div>
            {#if showComparison}
                <ComparisonValueTooltip title="Market share" rows={comparisonRowsMarketShare(sorted, viewerFounderId)}>
                    <span class="text-base font-semibold">{selectedCompany.marketShare.toFixed(3)}%</span>
                </ComparisonValueTooltip>
            {:else}
                <div class="text-base font-semibold">{selectedCompany.marketShare.toFixed(3)}%</div>
            {/if}
        </div>
        <div>
            <div class="flex items-center text-xs text-gray-400">
                Product Quality
                <MetricTooltip
                    text="A measure of your product's quality on a scale of 0-100. Higher quality improves customer satisfaction, brand strength, and can increase revenue."
                />
            </div>
            {#if showComparison}
                <ComparisonValueTooltip
                    title="Product quality"
                    rows={comparisonRowsProductQuality(sorted, viewerFounderId)}
                >
                    <span class="text-base font-semibold">{selectedCompany.productQuality.toFixed(1)}/100</span>
                </ComparisonValueTooltip>
            {:else}
                <div class="text-base font-semibold">{selectedCompany.productQuality.toFixed(1)}/100</div>
            {/if}
            <div class="mt-1 h-1.5 w-full rounded-full bg-gray-700">
                <div class="h-1.5 rounded-full bg-blue-500" style="width: {selectedCompany.productQuality}%"></div>
            </div>
        </div>
        <div>
            <div class="flex items-center text-xs text-gray-400">
                Brand Strength
                <MetricTooltip
                    text="The strength of your company's brand on a scale of 0-100. Strong brands command premium prices and customer loyalty, improving revenue and market position."
                />
            </div>
            {#if showComparison}
                <ComparisonValueTooltip
                    title="Brand strength"
                    rows={comparisonRowsBrandStrength(sorted, viewerFounderId)}
                >
                    <span class="text-base font-semibold">{selectedCompany.brandStrength.toFixed(1)}/100</span>
                </ComparisonValueTooltip>
            {:else}
                <div class="text-base font-semibold">{selectedCompany.brandStrength.toFixed(1)}/100</div>
            {/if}
            <div class="mt-1 h-1.5 w-full rounded-full bg-gray-700">
                <div class="h-1.5 rounded-full bg-purple-500" style="width: {selectedCompany.brandStrength}%"></div>
            </div>
        </div>
    </div>
</div>

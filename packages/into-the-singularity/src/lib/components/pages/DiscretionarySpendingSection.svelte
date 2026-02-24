<script lang="ts">
    import type { Industry, WeeklyBudget } from '$lib/game/types';
    import { INDUSTRY_BUDGET_PREFERENCES, getRecommendedRange } from '$lib/game/constants/industryBudgetPreferences';
    import BudgetSlider from './BudgetSlider.svelte';
    import CurrencyAmount from '$lib/components/CurrencyAmount.svelte';
    import MetricTooltip from '$lib/components/MetricTooltip.svelte';

    const TOOLTIP_RD = `R&D (research and development) improves product quality and unlocks technology milestones, which boosts revenue and valuation. Allocating within your industry's recommended range improves budget efficiency.

Low R&D causes product quality to decay over time (especially when engineering and manufacturing are also low) and caps your maximum achievable quality. High R&D is essential in tech-heavy industries but uses discretionary budget that could go to marketing or operations.`;

    const TOOLTIP_MARKETING = `Marketing builds brand strength, which increases revenue and your competitiveness for market share. Allocating within your industry's recommended range improves budget efficiency.

Low marketing causes brand strength to decay and caps your maximum achievable brand. High marketing helps you win and retain customers but uses discretionary budget that could go to R&D or engineering. Consumer-facing industries typically benefit from higher marketing.`;

    const TOOLTIP_LOBBYING = `Lobbying influences your industry's regulatory environment. Higher regulation lowers the per-company market share cap (from 50% toward 30%), which can help smaller players limit a dominant competitor.

Going above your industry's recommended lobbying max incurs an efficiency penalty. Lobbying uses discretionary budget and has diminishing returns. If you are the market leader, raising regulation caps your own share. Reserve lobbying for when regulatory exposure is high or you need to cap a rival.`;

    const TOOLTIP_ENGINEERING = `Engineering supports product quality and revenue through the engineering efficiency multiplier. Allocating within your industry's recommended range improves budget efficiency and avoids quality decay.

Low engineering (especially combined with low manufacturing) causes product quality to decay and caps your maximum achievable quality. High engineering is important in technical industries but competes with R&D and manufacturing for budget.`;

    const TOOLTIP_MANUFACTURING = `Manufacturing supports product quality and revenue through the manufacturing efficiency multiplier. Allocating within your industry's recommended range improves budget efficiency and avoids quality decay.

Low manufacturing (especially combined with low engineering) causes product quality to decay and caps your maximum achievable quality. Higher manufacturing helps deliver consistent quality at scale.`;

    const TOOLTIP_RESERVE = `Reserve is the unallocated portion of your discretionary budget—whatever is left after R&D, marketing, lobbying, engineering, and manufacturing. Keeping a small reserve (at least 5%) avoids a mild efficiency penalty for having no buffer.

There is no penalty for holding a high reserve. A larger reserve gives you flexibility for future weeks, hiring, or investments.`;

    interface Props {
        budget: WeeklyBudget;
        discretionaryBudget: number;
        allocatedPercent: number;
        reservePercent: number;
        formatCurrency: (amount: number | null | undefined) => string;
        normalizePercentages: () => void;
        onBudgetChange?: () => void;
        industry?: Industry;
    }

    let { budget, discretionaryBudget, allocatedPercent, reservePercent, formatCurrency, normalizePercentages, onBudgetChange, industry }: Props = $props();

    const prefs = $derived(industry ? INDUSTRY_BUDGET_PREFERENCES[industry] : undefined);

    const rdAmount = $derived(discretionaryBudget * (budget.rdPercent / 100));
    const marketingAmount = $derived(discretionaryBudget * (budget.marketingPercent / 100));
    const lobbyingAmount = $derived(discretionaryBudget * (budget.lobbyingPercent / 100));
    const engineeringAmount = $derived(discretionaryBudget * (budget.engineeringPercent / 100));
    const manufacturingAmount = $derived(discretionaryBudget * (budget.manufacturingPercent / 100));
    const reserveAmount = $derived(discretionaryBudget * (reservePercent / 100));

    function sumOfFive(): number {
        return budget.rdPercent + budget.marketingPercent + budget.lobbyingPercent +
               budget.engineeringPercent + budget.manufacturingPercent;
    }

    function handleRdChange(newValue: number) {
        budget.rdPercent = newValue;
        onBudgetChange?.();
        if (sumOfFive() > 100) {
            normalizePercentages();
        }
    }

    function handleMarketingChange(newValue: number) {
        budget.marketingPercent = newValue;
        onBudgetChange?.();
        if (sumOfFive() > 100) {
            normalizePercentages();
        }
    }

    function handleLobbyingChange(newValue: number) {
        budget.lobbyingPercent = newValue;
        onBudgetChange?.();
        if (sumOfFive() > 100) {
            normalizePercentages();
        }
    }

    function handleEngineeringChange(newValue: number) {
        budget.engineeringPercent = newValue;
        onBudgetChange?.();
        if (sumOfFive() > 100) {
            normalizePercentages();
        }
    }

    function handleManufacturingChange(newValue: number) {
        budget.manufacturingPercent = newValue;
        onBudgetChange?.();
        if (sumOfFive() > 100) {
            normalizePercentages();
        }
    }
</script>

<div class="game-panel p-6">
    <h3 class="text-xl font-semibold mb-4">Discretionary Spending</h3>
    <div class="mb-4">
        <div class="text-sm text-gray-400 mb-2">
            Available Discretionary Budget: <CurrencyAmount value={formatCurrency(discretionaryBudget)} />
        </div>
        <div class="text-sm {allocatedPercent > 100 ? 'text-red-400' : 'text-gray-400'}">
            Allocated: {allocatedPercent.toFixed(1)}% {allocatedPercent > 100 ? '(exceeds 100%)' : ''} · Reserve: {reservePercent.toFixed(1)}%
        </div>
    </div>

    <div class="space-y-4">
        <BudgetSlider
            id="rd-percent"
            label="R&D"
            value={budget.rdPercent}
            amount={formatCurrency(rdAmount)}
            onChange={handleRdChange}
            recommendedRange={getRecommendedRange(prefs?.rdGuidance)}
            tooltip={TOOLTIP_RD}
        />
        <BudgetSlider
            id="marketing-percent"
            label="Marketing"
            value={budget.marketingPercent}
            amount={formatCurrency(marketingAmount)}
            onChange={handleMarketingChange}
            recommendedRange={getRecommendedRange(prefs?.marketingGuidance)}
            tooltip={TOOLTIP_MARKETING}
        />
        <BudgetSlider
            id="lobbying-percent"
            label="Lobbying"
            value={budget.lobbyingPercent}
            amount={formatCurrency(lobbyingAmount)}
            onChange={handleLobbyingChange}
            recommendedMax={prefs?.lobbyingMax}
            tooltip={TOOLTIP_LOBBYING}
        />
        <BudgetSlider
            id="engineering-percent"
            label="Engineering"
            value={budget.engineeringPercent}
            amount={formatCurrency(engineeringAmount)}
            onChange={handleEngineeringChange}
            recommendedRange={getRecommendedRange(prefs?.engineeringGuidance)}
            tooltip={TOOLTIP_ENGINEERING}
        />
        <BudgetSlider
            id="manufacturing-percent"
            label="Manufacturing"
            value={budget.manufacturingPercent}
            amount={formatCurrency(manufacturingAmount)}
            onChange={handleManufacturingChange}
            recommendedRange={getRecommendedRange(prefs?.manufacturingGuidance)}
            tooltip={TOOLTIP_MANUFACTURING}
        />
        <div class="flex justify-between items-baseline gap-2 mb-2 flex-wrap">
            <span class="flex items-baseline gap-2">
                <span class="text-sm font-medium text-gray-400">Reserve (leftover): {reservePercent.toFixed(1)}%</span>
                <MetricTooltip text={TOOLTIP_RESERVE} />
            </span>
            <span class="text-sm text-gray-400 shrink-0"><CurrencyAmount value={formatCurrency(reserveAmount)} /></span>
        </div>
    </div>
</div>

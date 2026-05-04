<script lang="ts">
    import type { Company, Industry, MacroState, WeeklyBudget } from '$lib/game/types';
    import { INDUSTRY_BUDGET_PREFERENCES, getRecommendedRange } from '$lib/game/constants/industryBudgetPreferences';
    import { computeCumulativeMarginalImpacts } from '$lib/game/company/budget/discretionaryAllocationPreview';
    import BudgetSlider from './BudgetSlider.svelte';
    import AllocationImpactRow from './AllocationImpactRow.svelte';
    import { CurrencyAmount, MetricTooltip } from 'shared-ui';
    import type { CurrencyScaleTooltipMode } from 'shared-ui/utils/currencyScaleTooltip';

    const TOOLTIP_RD = `R&D (research and development) improves product quality and unlocks technology milestones, which boosts revenue and valuation. Allocating within your industry's recommended range improves budget efficiency.

Low R&D causes product quality to decay over time (especially when engineering and manufacturing are also low) and caps your maximum achievable quality. High R&D is essential in tech-heavy industries but uses discretionary budget that could go to marketing or operations.`;

    const TOOLTIP_SAFETY_SHARE = `Safety research share: percentage of R&D dollars routed to safety/alignment work instead of capability work.

Safety research builds your company's safety score, which reduces the probability and severity of AI safety incidents (brand damage + industry-wide fear and regulatory tightening) — and at industry scale loosens regulatory pressure on the whole sector.

Trade-off: safety dollars do NOT advance milestone progress, product quality, or patent unlocks. Cranking this to 100% halts capability progress for the week.`;

    const TOOLTIP_MARKETING = `Marketing builds brand strength, which increases revenue and your competitiveness for market share. Allocating within your industry's recommended range improves budget efficiency.

Low marketing causes brand strength to decay and caps your maximum achievable brand. High marketing helps you win and retain customers but uses discretionary budget that could go to R&D or engineering. Consumer-facing industries typically benefit from higher marketing.`;

    const TOOLTIP_ENGINEERING = `Engineering supports product quality and revenue through the engineering efficiency multiplier. Allocating within your industry's recommended range improves budget efficiency and avoids quality decay.

Low engineering (especially combined with low manufacturing) causes product quality to decay and caps your maximum achievable quality. High engineering is important in technical industries but competes with R&D and manufacturing for budget.`;

    const TOOLTIP_MANUFACTURING = `Manufacturing supports product quality and revenue through the manufacturing efficiency multiplier. Allocating within your industry's recommended range improves budget efficiency and avoids quality decay.

Low manufacturing (especially combined with low engineering) causes product quality to decay and caps your maximum achievable quality. Higher manufacturing helps deliver consistent quality at scale.`;

    const TOOLTIP_RESERVE = `Reserve is the unallocated portion of your discretionary budget—whatever is left after R&D, marketing, engineering, and manufacturing. Keeping a small reserve (at least 5%) avoids a mild efficiency penalty for having no buffer.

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
        currencyScaleTooltipMode?: CurrencyScaleTooltipMode;
        company?: Company | null;
        macro?: MacroState | null;
    }

    let {
        budget,
        discretionaryBudget,
        allocatedPercent,
        reservePercent,
        formatCurrency,
        normalizePercentages,
        onBudgetChange,
        industry,
        currencyScaleTooltipMode = 'usdFiat',
        company = null,
        macro = null
    }: Props = $props();

    const prefs = $derived(industry ? INDUSTRY_BUDGET_PREFERENCES[industry] : undefined);

    const impactCtx = $derived(company && macro ? { company, macro } : null);

    const impactsActive = $derived(
        impactCtx
            ? computeCumulativeMarginalImpacts(
                  impactCtx.company,
                  impactCtx.macro,
                  discretionaryBudget,
                  budget
              )
            : null
    );

    const rdAmount = $derived(discretionaryBudget * (budget.rdPercent / 100));
    const marketingAmount = $derived(discretionaryBudget * (budget.marketingPercent / 100));
    const engineeringAmount = $derived(discretionaryBudget * (budget.engineeringPercent / 100));
    const manufacturingAmount = $derived(discretionaryBudget * (budget.manufacturingPercent / 100));
    const reserveAmount = $derived(discretionaryBudget * (reservePercent / 100));

    const rdSafetyShare = $derived(budget.rdSafetyShare ?? 0);
    const rdSafetyAmount = $derived(rdAmount * (rdSafetyShare / 100));
    const rdCapabilityAmount = $derived(rdAmount - rdSafetyAmount);

    function handleSafetyShareChange(newValue: number) {
        budget.rdSafetyShare = Math.max(0, Math.min(100, newValue));
        onBudgetChange?.();
    }

    function sumOfFour(): number {
        return budget.rdPercent + budget.marketingPercent +
               budget.engineeringPercent + budget.manufacturingPercent;
    }

    function handleRdChange(newValue: number) {
        budget.rdPercent = newValue;
        onBudgetChange?.();
        if (sumOfFour() > 100) {
            normalizePercentages();
        }
    }

    function handleMarketingChange(newValue: number) {
        budget.marketingPercent = newValue;
        onBudgetChange?.();
        if (sumOfFour() > 100) {
            normalizePercentages();
        }
    }

    function handleEngineeringChange(newValue: number) {
        budget.engineeringPercent = newValue;
        onBudgetChange?.();
        if (sumOfFour() > 100) {
            normalizePercentages();
        }
    }

    function handleManufacturingChange(newValue: number) {
        budget.manufacturingPercent = newValue;
        onBudgetChange?.();
        if (sumOfFour() > 100) {
            normalizePercentages();
        }
    }
</script>

<div class="game-panel p-4">
    <h3 class="text-lg font-semibold mb-2">Discretionary Spending</h3>
    <div class="mb-2">
        <div class="text-xs text-gray-400 mb-1">
            Available Discretionary Budget: <CurrencyAmount
                value={formatCurrency(discretionaryBudget)}
                scaleAmount={discretionaryBudget}
                scaleTooltipMode={currencyScaleTooltipMode}
            />
        </div>
        <div class="text-xs {allocatedPercent > 100 ? 'text-red-400' : 'text-gray-400'}">
            Allocated: {allocatedPercent.toFixed(1)}% {allocatedPercent > 100 ? '(exceeds 100%)' : ''} · Reserve: {reservePercent.toFixed(1)}%
        </div>
    </div>

    <div class="space-y-3">
        <BudgetSlider
            id="rd-percent"
            label="R&D"
            value={budget.rdPercent}
            amount={formatCurrency(rdAmount)}
            scaleAmount={rdAmount}
            scaleTooltipMode={currencyScaleTooltipMode}
            onChange={handleRdChange}
            recommendedRange={getRecommendedRange(prefs?.rdGuidance)}
            tooltip={TOOLTIP_RD}
        />
        <div class="ml-4 pl-3 border-l border-gray-700/60">
            <BudgetSlider
                id="rd-safety-share"
                label="↳ Safety share of R&D"
                value={rdSafetyShare}
                amount={formatCurrency(rdSafetyAmount)}
                scaleAmount={rdSafetyAmount}
                scaleTooltipMode={currencyScaleTooltipMode}
                onChange={handleSafetyShareChange}
                tooltip={TOOLTIP_SAFETY_SHARE}
                inlineSlider
            />
            <p class="text-xs text-gray-500 mt-1">
                Capability: {formatCurrency(rdCapabilityAmount)} · Safety: {formatCurrency(rdSafetyAmount)}
            </p>
        </div>
        <BudgetSlider
            id="marketing-percent"
            label="Marketing"
            value={budget.marketingPercent}
            amount={formatCurrency(marketingAmount)}
            scaleAmount={marketingAmount}
            scaleTooltipMode={currencyScaleTooltipMode}
            onChange={handleMarketingChange}
            recommendedRange={getRecommendedRange(prefs?.marketingGuidance)}
            tooltip={TOOLTIP_MARKETING}
        />
        <BudgetSlider
            id="engineering-percent"
            label="Engineering"
            value={budget.engineeringPercent}
            amount={formatCurrency(engineeringAmount)}
            scaleAmount={engineeringAmount}
            scaleTooltipMode={currencyScaleTooltipMode}
            onChange={handleEngineeringChange}
            recommendedRange={getRecommendedRange(prefs?.engineeringGuidance)}
            tooltip={TOOLTIP_ENGINEERING}
        />
        <BudgetSlider
            id="manufacturing-percent"
            label="Manufacturing"
            value={budget.manufacturingPercent}
            amount={formatCurrency(manufacturingAmount)}
            scaleAmount={manufacturingAmount}
            scaleTooltipMode={currencyScaleTooltipMode}
            onChange={handleManufacturingChange}
            recommendedRange={getRecommendedRange(prefs?.manufacturingGuidance)}
            tooltip={TOOLTIP_MANUFACTURING}
        />
        <div class="flex justify-between items-baseline gap-2 mb-1 flex-wrap">
            <span class="flex items-baseline gap-2">
                <span class="text-xs font-medium text-gray-400">Reserve (leftover): {reservePercent.toFixed(1)}%</span>
                <MetricTooltip text={TOOLTIP_RESERVE} />
            </span>
            <span class="text-xs text-gray-400 shrink-0">
                <CurrencyAmount
                    value={formatCurrency(reserveAmount)}
                    scaleAmount={reserveAmount}
                    scaleTooltipMode={currencyScaleTooltipMode}
                />
            </span>
        </div>
        <AllocationImpactRow impacts={impactsActive} />
    </div>
</div>

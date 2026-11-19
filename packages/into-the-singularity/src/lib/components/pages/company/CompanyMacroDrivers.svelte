<script lang="ts">
    import type { Company, MacroState } from '#lib/game/types.js';
    import { INDUSTRIES, INDUSTRY_TECH_PROGRESS_CATEGORIES } from '#lib/game/constants/index.js';
    import type { TechCategory } from '#lib/game/techTree/techTreeMilestonesTypes.js';

    interface Props {
        company: Company;
        macro: MacroState;
        /** Recent GDP growth rates (e.g. last buckets in chart period) for a compact trend hint. */
        gdpGrowthRecent?: number[];
    }

    let { company, macro, gdpGrowthRecent = [] }: Props = $props();

    const industryLabel = $derived(INDUSTRIES[company.industry]?.name ?? company.industry);

    const regulatoryScore = $derived(macro.regulatoryEnvironment[company.industry] ?? 0.5);

    const tamModifier = $derived(macro.industryTAMModifiers?.[company.industry] ?? 1);

    const gdpGrowth = $derived(macro.gdpGrowthRate);

    const techCategories = $derived(INDUSTRY_TECH_PROGRESS_CATEGORIES[company.industry]);

    function techMultiplier(cat: TechCategory): number {
        return macro.techProgressMultiplier?.[cat] ?? 1;
    }

    /** Map multiplier 0.5–1.5 to 0–100 for bar width */
    function techBarPercent(m: number): number {
        const clamped = Math.max(0.5, Math.min(1.5, m));
        return ((clamped - 0.5) / 1) * 100;
    }

    function formatGdp(r: number): string {
        return `${(r * 100).toFixed(2)}%`;
    }

    const gdpTrendHint = $derived.by(() => {
        const pts = gdpGrowthRecent.filter(n => Number.isFinite(n));
        if (pts.length < 2) return null;
        const last = pts[pts.length - 1]!;
        const prev = pts[pts.length - 2]!;
        if (last > prev) return 'recent buckets: up vs prior';
        if (last < prev) return 'recent buckets: down vs prior';
        return 'recent buckets: flat vs prior';
    });

    const categoryTitle: Record<TechCategory, string> = {
        ai: 'AI',
        robotics: 'Robotics',
        energy: 'Energy',
        materials: 'Materials',
        biotech: 'Biotech',
        neurotech: 'Neurotech',
        quantum: 'Quantum',
        space: 'Space'
    };
</script>

<div class="game-panel p-4">
    <h2 class="mb-1 text-xl font-bold">Macro drivers (model inputs)</h2>
    <p class="mb-4 text-xs leading-snug text-gray-500">
        High-level simulation dials that feed revenue, tech, and competition for <strong>{industryLabel}</strong>. Not a
        full P&amp;L breakdown.
    </p>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div class="space-y-1">
            <div class="flex items-baseline justify-between gap-2">
                <span class="text-sm text-gray-400">Regulatory (your industry)</span>
                <span class="text-sm text-cyan-300 tabular-nums">{Math.round(regulatoryScore * 100)}%</span>
            </div>
            <div
                class="h-2 w-full overflow-hidden rounded-full bg-gray-700"
                role="meter"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(regulatoryScore * 100)}
                aria-label="Regulatory score for your industry from 0 to 100 percent"
            >
                <div
                    class="h-full rounded-full bg-gradient-to-r from-slate-600 to-cyan-500 transition-[width] duration-300"
                    style={`width: ${regulatoryScore * 100}%`}
                ></div>
            </div>
        </div>

        <div class="space-y-1">
            <div class="flex items-baseline justify-between gap-2">
                <span class="text-sm text-gray-400">Industry TAM modifier</span>
                <span class="text-sm text-cyan-300 tabular-nums">×{tamModifier.toFixed(3)}</span>
            </div>
            <p class="text-xs text-gray-500">Stacked multipliers on addressable market (events + policy).</p>
        </div>

        <div class="space-y-1 sm:col-span-2">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
                <span class="text-sm text-gray-400">GDP growth (global)</span>
                <span class="text-sm text-cyan-300 tabular-nums">{formatGdp(gdpGrowth)}</span>
            </div>
            {#if gdpTrendHint}
                <p class="text-xs text-gray-500">{gdpTrendHint}</p>
            {/if}
        </div>
    </div>

    <div class="mt-5 border-t border-gray-700 pt-4">
        <h3 class="mb-3 text-sm font-semibold text-gray-300">Tech progress multipliers (your industry focus)</h3>
        <div class="space-y-3">
            {#each techCategories as cat}
                {@const m = techMultiplier(cat)}
                <div class="space-y-1">
                    <div class="flex items-baseline justify-between gap-2">
                        <span class="text-xs text-gray-400">{categoryTitle[cat]}</span>
                        <span class="text-xs text-gray-200 tabular-nums">×{m.toFixed(3)}</span>
                    </div>
                    <div
                        class="h-1.5 w-full overflow-hidden rounded-full bg-gray-700"
                        role="meter"
                        aria-valuemin={50}
                        aria-valuemax={150}
                        aria-valuenow={Math.round(m * 100)}
                        aria-label={`${categoryTitle[cat]} tech progress multiplier, 0.5 to 1.5`}
                    >
                        <div
                            class="h-full rounded-full bg-gradient-to-r from-violet-700 to-emerald-500 transition-[width] duration-300"
                            style={`width: ${techBarPercent(m)}%`}
                        ></div>
                    </div>
                </div>
            {/each}
        </div>
    </div>
</div>

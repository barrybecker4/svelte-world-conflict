<script lang="ts">
    import {
        IMPACT_DISPLAY_NEGLIGIBLE_MAGNITUDE01,
        type AllocationImpactMetricId,
        type ImpactArrow
    } from '$lib/game/company/budget/discretionaryAllocationPreview';
    import { MetricTooltip } from 'shared-ui';

    interface Props {
        impacts: Record<AllocationImpactMetricId, ImpactArrow> | null;
    }

    let { impacts }: Props = $props();

    const TOOLTIP_MARGINAL_IMPACT = `Combined marginal impact from small increases on each discretionary slider. Gray dot when the effect is negligible. Green arrows: net helpful; red arrows: net tradeoff. Safety and AI risk blend strain signals with marginals when R&D is funded.`;

    const DISPLAY_METRIC_IDS: AllocationImpactMetricId[] = [
        'qualityNet',
        'brandNet',
        'engineeringEfficiency',
        'manufacturingEfficiency',
        'safetyScoreDelta',
        'incidentSeverity'
    ];

    const shortLabels: Record<AllocationImpactMetricId, string> = {
        qualityNet: 'Quality',
        brandNet: 'Brand',
        engineeringEfficiency: 'Eng eff',
        manufacturingEfficiency: 'Mfg eff',
        budgetEfficiency: 'Budget eff',
        safetyScoreDelta: 'Safety',
        incidentSeverity: 'AI risk'
    };

    const EPS = 1e-9;

    function isNegligible(a: ImpactArrow): boolean {
        return a.direction === 'flat' || a.magnitude01 < IMPACT_DISPLAY_NEGLIGIBLE_MAGNITUDE01;
    }

    function magnitudeBand(a: ImpactArrow): 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 {
        if (isNegligible(a)) return 0;
        const t = a.magnitude01;
        const step = Math.ceil(Math.min(1, Math.max(0, t)) * 8);
        return Math.min(8, Math.max(1, step)) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
    }

    function arrowScale(a: ImpactArrow): number {
        if (isNegligible(a)) return 1;
        return 1 + a.magnitude01 * 0.85;
    }

    function arrowBandClasses(band: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8): string {
        switch (band) {
            case 0:
                return 'text-[0.65rem] leading-none font-normal';
            case 1:
                return 'text-[0.7rem] leading-none font-normal';
            case 2:
                return 'text-[0.75rem] leading-none font-medium';
            case 3:
                return 'text-xs leading-none font-semibold';
            case 4:
                return 'text-sm leading-none font-semibold';
            case 5:
                return 'text-[0.95rem] leading-none font-bold';
            case 6:
                return 'text-base leading-none font-bold';
            case 7:
                return 'text-lg leading-none font-extrabold';
            case 8:
                return 'text-xl leading-none font-black';
            default:
                return 'text-xs leading-none font-medium';
        }
    }
</script>

{#if impacts}
    <div
        class="mt-3 pt-3 border-t border-gray-700/60"
        aria-label="Combined marginal weekly effects from slightly increasing each discretionary slider"
    >
        <div class="flex items-center gap-1 mb-2">
            <span class="text-[0.65rem] font-semibold tracking-wide text-gray-500 uppercase">Marginal impact</span>
            <MetricTooltip text={TOOLTIP_MARGINAL_IMPACT} />
        </div>
        <div class="flex flex-wrap gap-x-3 gap-y-2 leading-tight" role="group">
            {#each DISPLAY_METRIC_IDS as metricId (metricId)}
                {@const a = impacts[metricId]}
                {@const negligible = isNegligible(a)}
                {@const band = magnitudeBand(a)}
                {@const arrowColor = negligible
                    ? 'text-gray-500'
                    : a.direction === 'up'
                      ? 'text-emerald-400'
                      : 'text-red-400'}
                {@const arrow = negligible
                    ? '·'
                    : Math.abs(a.delta) < EPS
                      ? '·'
                      : a.delta > 0
                        ? '↑'
                        : '↓'}
                {@const arrowCls = arrowBandClasses(band)}
                <span
                    class="inline-flex items-center gap-1 rounded-md px-1.5 py-1 bg-gray-800/60 text-[0.65rem] font-medium text-gray-400"
                >
                    <span class="shrink-0">{shortLabels[metricId]}</span>
                    <span
                        class="inline-flex min-w-[0.55em] items-center justify-center tabular-nums {arrowColor} {arrowCls} transition-transform duration-150"
                        style="transform: scale({arrowScale(a)}); transform-origin: center center;"
                        aria-hidden="true"
                    >{arrow}</span>
                </span>
            {/each}
        </div>
    </div>
{/if}

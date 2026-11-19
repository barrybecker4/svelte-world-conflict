<script lang="ts">
    import type { MacroState } from '#lib/game/types.js';
    import { MetricTooltip } from 'shared-ui';
    import {
        createRegimeHysteresisMemory,
        getMacroRegimeReadoutsStable,
        REGIME_NONE_READOUT,
        type MacroRegimeReadout,
        type RegimeHysteresisMemory
    } from '#lib/game/macro/regimeReadouts.js';

    interface Props {
        macro: MacroState;
        inflationVolatilityMultiplier?: number;
    }

    let { macro, inflationVolatilityMultiplier }: Props = $props();

    /** Keep regime labels on screen briefly after the latched signal drops, so tooltips stay usable. */
    const GRACE_MS = 2500;

    /** Not `$state`: updating these every tick would retrigger $effect and freeze (infinite loop). */
    let hysteresisMemory: RegimeHysteresisMemory = createRegimeHysteresisMemory();
    let removedAt: Record<string, number> = {};
    let lastHints: Record<string, string | undefined> = {};
    let prevStableLabels: ReadonlySet<string> = new Set();

    let displayedReadouts = $state<MacroRegimeReadout[]>([]);

    $effect(() => {
        macro;
        inflationVolatilityMultiplier;

        const opts = { inflationVolatilityMultiplier };
        const { readouts: stable, memory } = getMacroRegimeReadoutsStable(macro, opts, hysteresisMemory);
        hysteresisMemory = memory;

        const now = Date.now();
        const stableLabels = stable.map(r => r.label);

        for (const r of stable) {
            lastHints = { ...lastHints, [r.label]: r.hint };
        }

        let nextRemoved = { ...removedAt };
        for (const label of stableLabels) {
            if (nextRemoved[label] !== undefined) {
                const { [label]: _d, ...rest } = nextRemoved;
                nextRemoved = rest;
            }
        }
        for (const label of prevStableLabels) {
            if (!stableLabels.includes(label) && nextRemoved[label] === undefined) {
                nextRemoved[label] = now + GRACE_MS;
            }
        }
        for (const label of Object.keys(nextRemoved)) {
            if (now >= nextRemoved[label]!) {
                const { [label]: _d, ...rest } = nextRemoved;
                nextRemoved = rest;
            }
        }
        removedAt = nextRemoved;
        prevStableLabels = new Set(stableLabels);

        const sset = new Set(stableLabels);
        const ghosts: MacroRegimeReadout[] = [];
        for (const [label, until] of Object.entries(nextRemoved)) {
            if (now < until && !sset.has(label)) {
                ghosts.push({ label, hint: lastHints[label] });
            }
        }

        displayedReadouts = [...stable, ...ghosts];
    });
</script>

<div class="flex flex-wrap items-center gap-2">
    <span class="shrink-0 text-xs text-gray-500">Regime</span>
    {#if displayedReadouts.length === 0}
        <span
            class="inline-flex items-center gap-1 rounded-md border border-gray-600/80 bg-gray-800/60 px-2 py-0.5 text-xs text-gray-400"
        >
            {REGIME_NONE_READOUT.label}
            <MetricTooltip text={REGIME_NONE_READOUT.hint ?? ''} />
        </span>
    {:else}
        {#each displayedReadouts as r (r.label)}
            <span
                class="inline-flex items-center gap-1 rounded-md border border-gray-600/80 bg-gray-800/80 px-2 py-0.5 text-xs text-gray-200"
            >
                {r.label}
                {#if r.hint}
                    <MetricTooltip text={r.hint} />
                {/if}
            </span>
        {/each}
    {/if}
</div>

<script lang="ts">
    import MacroRegimeReadouts from '#lib/components/MacroRegimeReadouts.svelte';
    import type { MacroState } from '#lib/game/types.js';

    interface Props {
        macro: MacroState;
        inflationVolatilityMultiplier?: number;
    }

    let { macro, inflationVolatilityMultiplier }: Props = $props();
</script>

<div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
    <h2 class="text-xl font-bold">Markets</h2>
    <MacroRegimeReadouts {macro} {inflationVolatilityMultiplier} />
</div>

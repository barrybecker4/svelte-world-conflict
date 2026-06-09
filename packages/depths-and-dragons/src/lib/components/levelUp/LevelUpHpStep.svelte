<script lang="ts">
    import { Button } from 'shared-ui';
    import { previewAverageHpGain, previewNewMaxHp } from '@dnd/game-core/sheet/progression/levelUpCommit';
    import type { CharacterSheet } from '@dnd/game-core/types';

    interface Props {
        sheet: CharacterSheet;
        targetLevel: number;
        rollTotal: number | null;
        rolling: boolean;
        onTakeAverage: () => void;
        onRoll: () => void;
        onConfirmRoll: () => void;
    }

    let {
        sheet,
        targetLevel,
        rollTotal,
        rolling,
        onTakeAverage,
        onRoll,
        onConfirmRoll
    }: Props = $props();

    const averageGain = $derived(previewAverageHpGain(sheet));
    const averageMax = $derived(previewNewMaxHp(sheet, averageGain));
</script>

<div class="level-up-step">
    <h3 class="text-lg font-semibold text-amber-100">Hit points — level {targetLevel}</h3>
    <p class="mt-2 text-sm text-stone-300">
        Choose average hit points or roll your class hit die plus Constitution modifier.
    </p>
    <div class="mt-4 flex flex-col gap-3">
        {#if rollTotal == null}
            <Button variant="primary" onclick={onTakeAverage}>
                Take average (+{averageGain} HP, max {averageMax})
            </Button>
            <Button variant="secondary" disabled={rolling} onclick={onRoll}>
                {rolling ? 'Rolling…' : 'Roll hit die'}
            </Button>
        {:else}
            <p class="text-amber-200">You rolled +{rollTotal} HP (max {previewNewMaxHp(sheet, rollTotal)}).</p>
            <p class="text-sm text-stone-400">This roll is final — confirm it to continue.</p>
            <Button variant="primary" onclick={onConfirmRoll}>Confirm roll</Button>
        {/if}
    </div>
</div>

<style>
    .level-up-step {
        width: 100%;
    }
</style>

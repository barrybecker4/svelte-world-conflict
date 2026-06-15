<script lang="ts">
    import { onMount } from 'svelte';
    import LevelUpHpStep from './LevelUpHpStep.svelte';
    import LevelUpAsiStep from './LevelUpAsiStep.svelte';
    import LevelUpSpellStep from './LevelUpSpellStep.svelte';
    import { currentPendingStep } from '@dnd/game-core/sheet/progression/pendingLevelUp';
    import type { PendingLevelUp } from '@dnd/game-core/types';
    import type { CharacterSheet } from '@dnd/game-core/types';
    import type { AbilityKey } from '@dnd/game-core/sheet/progression/levelUpTypes';
    import type { Spell } from '@dnd/game-core/types';
    import { dndAudioSystem } from '$lib/client/audio/DndAudioSystem';
    import { SOUNDS } from '$lib/client/audio/sounds';

    interface Props {
        pending: PendingLevelUp;
        sheet: CharacterSheet;
        hpRollTotal: number | null;
        hpRolling: boolean;
        onTakeAverageHp: () => void;
        onRollHp: () => void;
        onConfirmHpRoll: () => void;
        onCommitAsi: (abilityAdd: Partial<Record<AbilityKey, number>>) => void;
        onCommitSpells: (spells: Spell[]) => void;
    }

    let {
        pending,
        sheet,
        hpRollTotal,
        hpRolling,
        onTakeAverageHp,
        onRollHp,
        onConfirmHpRoll,
        onCommitAsi,
        onCommitSpells
    }: Props = $props();

    const step = $derived(currentPendingStep(pending));
    const stepIndex = $derived(pending.completedSteps.length + 1);
    const stepCount = $derived(pending.steps.length);

    onMount(() => {
        dndAudioSystem.playSound(SOUNDS.LEVEL_UP);
    });
</script>

<div class="level-up-overlay" role="dialog" aria-labelledby="level-up-title">
    <div class="level-up-card">
        <h2 id="level-up-title" class="text-xl font-bold text-amber-100">Level-up ceremony</h2>
        <p class="mt-1 text-sm text-stone-400">
            {sheet.name} · level {pending.fromLevel} → {pending.targetLevel} · step {stepIndex} of
            {stepCount}
        </p>

        {#if step === 'hp'}
            <div class="mt-4">
                <LevelUpHpStep
                    {sheet}
                    targetLevel={pending.targetLevel}
                    rollTotal={hpRollTotal}
                    rolling={hpRolling}
                    onTakeAverage={onTakeAverageHp}
                    onRoll={onRollHp}
                    onConfirmRoll={onConfirmHpRoll}
                />
            </div>
        {:else if step === 'asi'}
            <div class="mt-4">
                <LevelUpAsiStep {sheet} onCommit={onCommitAsi} />
            </div>
        {:else if step === 'spell'}
            <div class="mt-4">
                <LevelUpSpellStep
                    {sheet}
                    targetLevel={pending.targetLevel}
                    onCommit={onCommitSpells}
                />
            </div>
        {/if}
    </div>
</div>

<style>
    .level-up-overlay {
        position: fixed;
        inset: 0;
        z-index: 55;
        display: flex;
        align-items: flex-start;
        justify-content: center;
        padding: 2rem 1rem;
        background: rgb(0 0 0 / 0.45);
        pointer-events: auto;
    }
    .level-up-card {
        max-width: 32rem;
        width: 100%;
        padding: 1.5rem;
        border-radius: 0.5rem;
        border: 2px solid rgb(217 119 6 / 0.9);
        box-shadow:
            0 0 0 1px rgb(251 191 36 / 0.25),
            0 12px 40px rgb(0 0 0 / 0.45);
        background: rgb(41 37 36 / 0.98);
    }
</style>

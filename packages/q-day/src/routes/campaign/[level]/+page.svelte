<script lang="ts">
    import { goto } from '$app/navigation';
    import { campaignProgress, isLevelId, type LevelId } from '#lib/campaign/index.js';
    import LevelShell from '#lib/components/campaign/LevelShell.svelte';

    let { params } = $props();

    const levelNumber = $derived(Number(params.level));
    const valid = $derived(isLevelId(levelNumber));
    const unlocked = $derived(valid && campaignProgress.isUnlocked(levelNumber));
    const levelId = $derived(valid ? (levelNumber as LevelId) : null);

    $effect(() => {
        if (!valid) {
            void goto('/campaign');
            return;
        }
        if (!unlocked) {
            void goto('/campaign');
        }
    });
</script>

{#if levelId !== null && unlocked}
    {#key levelId}
        <LevelShell {levelId} />
    {/key}
{/if}

<script lang="ts">
    import type { ActiveEvent } from '$lib/game/types';
    import { getCascadePreviewDisplay } from '$lib/game/events/cascadePreviewDisplay';
    import { findBlackSwanEvent } from '$lib/game/events/processor/core';
    import { formatGameDate } from '$lib/stores/gameState';
    import { getBlackSwanEventImagePath } from '$lib/client/eventImages';
    import { speak, cancel } from 'multiplayer-framework/shared';
    import { audioSystem, getBlackSwanSoundForEvent, playSoundSafe } from '$lib/client/audio';

    let { event = null, onClose = () => {} }: { event?: ActiveEvent | null, onClose?: () => void } = $props();

    let eventImageLoadFailed = $state(false);
    let lastSpokenEventId = $state<string | null>(null);
    let followUpsExpanded = $state(false);

    $effect(() => {
        const id = event?.id;
        if (id != null) eventImageLoadFailed = false;
    });

    $effect(() => {
        void event?.id;
        followUpsExpanded = false;
    });

    $effect(() => {
        const e = event;
        if (!e?.name || !audioSystem.getIsEnabled()) return;
        if (lastSpokenEventId === e.id) return;
        lastSpokenEventId = e.id;
        speak(e.name, { voicePreset: 'urgent' });
        const sound = getBlackSwanSoundForEvent(e.id);
        playSoundSafe(audioSystem, sound);
    });

    function handleClose() {
        cancel();
        onClose();
    }

    function getSeverityColor(severity: number): string {
        switch (severity) {
            case 5:
                return 'text-red-500';
            case 4:
                return 'text-orange-500';
            case 3:
                return 'text-yellow-500';
            case 2:
                return 'text-blue-500';
            default:
                return 'text-gray-400';
        }
    }

    function getSeverityStars(severity: number): string {
        return '★'.repeat(severity);
    }

    const isPositive = $derived(event?.isGood === true);
    const themeBorder = $derived(isPositive ? 'border-green-500' : 'border-red-500');
    const themeTitle = $derived(isPositive ? 'text-green-400' : 'text-red-400');
    const themeButton = $derived(isPositive ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700');

    const cascadePreview = $derived(
        event ? getCascadePreviewDisplay(findBlackSwanEvent(event.id)) : null
    );
</script>

{#if event}
    <div
        class="fixed inset-0 z-[2000] bg-black/45 backdrop-none-sm flex items-center justify-center"
        onclick={handleClose}
        onkeydown={(e) => e.key === 'Escape' && handleClose()}
        role="button"
        tabindex="0"
        aria-label="Close dialog"
    >
        <div
            class="bg-gray-800 rounded-lg p-6 max-w-2xl w-full mx-4 border-2 {themeBorder}"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="black-swan-title"
            tabindex="0"
        >
            <div class="flex items-center justify-between mb-4">
                <h2 id="black-swan-title" class="text-2xl font-bold {themeTitle}">{event.name}</h2>
                <button
                    onclick={handleClose}
                    class="text-gray-400 hover:text-white text-2xl"
                >
                    ×
                </button>
            </div>

            <div class="space-y-4">
                {#if !eventImageLoadFailed}
                    <div class="w-full max-h-80 rounded-lg overflow-hidden bg-gray-700">
                        <img
                            src={getBlackSwanEventImagePath(event.id)}
                            alt={event.description}
                            class="w-full h-80 object-cover object-center"
                            onerror={() => (eventImageLoadFailed = true)}
                        />
                    </div>
                {/if}
                <div class="space-y-3">
                    {#each event.description.split(/\n\n+/).filter(Boolean) as paragraph}
                        <p class="text-gray-300">{paragraph}</p>
                    {/each}
                </div>

                {#if event.appliedEffects && event.appliedEffects.length > 0}
                    <ul
                        class="list-disc list-inside space-y-1 text-sm text-gray-300 max-h-[7.5rem] overflow-y-auto pr-2"
                    >
                        {#each event.appliedEffects as effect}
                            <li>{effect.description}</li>
                        {/each}
                    </ul>
                {/if}

                {#if cascadePreview}
                    <div class="rounded-lg border border-gray-600/80 p-2">
                        <button
                            type="button"
                            class="flex w-full items-center gap-2 rounded-md text-left text-white hover:bg-gray-700/50 -m-0.5 p-1.5 transition-colors"
                            onclick={() => (followUpsExpanded = !followUpsExpanded)}
                            aria-expanded={followUpsExpanded}
                        >
                            <span
                                class="inline-block text-gray-400 text-[10px] leading-none shrink-0 transition-transform duration-150 {followUpsExpanded
                                    ? 'rotate-90'
                                    : ''}"
                                aria-hidden="true"
                            >▶</span>
                            <span class="text-sm font-semibold text-gray-200"
                                >Possible follow-ups ({cascadePreview.rows.length})</span
                            >
                        </button>
                        {#if followUpsExpanded}
                            <div class="space-y-2 mt-2 px-1 pb-1">
                                <p class="text-xs text-gray-400 leading-snug">
                                    {#if cascadePreview.mode === 'exclusive'}
                                        At most one of these may occur later. Bar length is share of total weight on a
                                        0–100% scale (labels rounded).
                                    {:else}
                                        Each line is rolled separately later; none, one, or more could happen. Bar length
                                        is approximate per-branch chance out of 100%.
                                    {/if}
                                </p>
                                <ul class="space-y-2 max-h-[9rem] overflow-y-auto pr-1">
                                    {#each cascadePreview.rows as row (`${row.targetId}-${row.delayLabel}`)}
                                        <li class="flex flex-col gap-1">
                                            <div class="flex items-start justify-between gap-2 text-sm">
                                                <span
                                                    class="font-medium text-gray-100 truncate"
                                                    title={row.targetName}>{row.targetName}</span
                                                >
                                                <span class="text-xs text-gray-400 shrink-0 text-right tabular-nums">
                                                    {row.delayLabel}
                                                    <span class="text-gray-500"> · </span>
                                                    {row.weightLabel}
                                                </span>
                                            </div>
                                            <div class="h-1.5 rounded bg-gray-700 overflow-hidden" aria-hidden="true">
                                                <div
                                                    class="h-full rounded bg-amber-600/90"
                                                    style="width: {Math.min(100, Math.max(0, row.barPercent))}%"
                                                ></div>
                                            </div>
                                        </li>
                                    {/each}
                                </ul>
                                <p class="text-xs text-gray-500 leading-snug">
                                    Follow-ups resolve in simulation when due; this is the scenario layout, not a
                                    guarantee of what will fire.
                                </p>
                            </div>
                        {/if}
                    </div>
                {/if}

                <div class="flex items-center justify-between pt-4 gap-4">
                    <div class="flex items-center gap-4 text-sm">
                        <div>
                            <span class="text-gray-400">Severity: </span>
                            <span class="font-semibold {getSeverityColor(event.severity)}">
                                {getSeverityStars(event.severity)}
                            </span>
                        </div>
                        <div>
                            <span class="text-gray-400">Date: </span>
                            <span class="text-gray-300">{formatGameDate(event.startDate)}</span>
                        </div>
                    </div>
                    <button
                        onclick={handleClose}
                        class="px-6 py-2 {themeButton} rounded font-medium shrink-0"
                    >
                        Acknowledge
                    </button>
                </div>
            </div>
        </div>
    </div>
{/if}


<script lang="ts">
    import type { ActiveEvent } from '#lib/game/types.js';
    import { getCascadePreviewDisplay } from '#lib/game/events/cascadePreviewDisplay.js';
    import { findBlackSwanEvent } from '#lib/game/events/processor/core.js';
    import { formatGameDate } from '#lib/stores/gameState.js';
    import { getBlackSwanEventImagePath } from '#lib/client/eventImages.js';
    import { speak, cancel } from 'multiplayer-framework/shared';
    import { audioSystem, getBlackSwanSoundForEvent, playSoundSafe } from '#lib/client/audio/index.js';

    let { event = null, onClose = () => {} }: { event?: ActiveEvent | null; onClose?: () => void } = $props();

    let eventImageLoadFailed = $state(false);
    let lastSpokenEventId = $state<string | null>(null);
    let followUpsExpanded = $state(false);
    let acknowledgeButton = $state<HTMLButtonElement | null>(null);

    $effect(() => {
        const id = event?.id;
        if (id != null) eventImageLoadFailed = false;
    });

    $effect(() => {
        void event?.id;
        followUpsExpanded = false;
    });

    $effect(() => {
        if (!event) return;
        queueMicrotask(() => acknowledgeButton?.focus());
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

    const cascadePreview = $derived(event ? getCascadePreviewDisplay(findBlackSwanEvent(event.id)) : null);
</script>

{#if event}
    <div
        class="backdrop-none-sm fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/45"
        onclick={handleClose}
        onkeydown={e => e.key === 'Escape' && handleClose()}
        role="presentation"
    >
        <div
            class="mx-4 w-full max-w-2xl rounded-lg border-2 bg-gray-800 p-6 {themeBorder}"
            onclick={e => e.stopPropagation()}
            onkeydown={e => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="black-swan-title"
            tabindex="-1"
        >
            <div class="mb-4 flex items-center justify-between">
                <h2 id="black-swan-title" class="text-2xl font-bold {themeTitle}">{event.name}</h2>
                <button onclick={handleClose} class="text-2xl text-gray-400 hover:text-white"> × </button>
            </div>

            <div class="space-y-4">
                {#if !eventImageLoadFailed}
                    <div class="max-h-80 w-full overflow-hidden rounded-lg bg-gray-700">
                        <img
                            src={getBlackSwanEventImagePath(event.id)}
                            alt={event.description}
                            class="h-80 w-full object-cover object-center"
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
                        class="max-h-[7.5rem] list-inside list-disc space-y-1 overflow-y-auto pr-2 text-sm text-gray-300"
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
                            class="-m-0.5 flex w-full items-center gap-2 rounded-md p-1.5 text-left text-white transition-colors hover:bg-gray-700/50"
                            onclick={() => (followUpsExpanded = !followUpsExpanded)}
                            aria-expanded={followUpsExpanded}
                        >
                            <span
                                class="inline-block shrink-0 text-[10px] leading-none text-gray-400 transition-transform duration-150 {followUpsExpanded
                                    ? 'rotate-90'
                                    : ''}"
                                aria-hidden="true">▶</span
                            >
                            <span class="text-sm font-semibold text-gray-200"
                                >Possible follow-ups ({cascadePreview.rows.length})</span
                            >
                        </button>
                        {#if followUpsExpanded}
                            <div class="mt-2 space-y-2 px-1 pb-1">
                                <p class="text-xs leading-snug text-gray-400">
                                    {#if cascadePreview.mode === 'exclusive'}
                                        At most one of these may occur later. Bar length is share of total weight on a
                                        0–100% scale (labels rounded).
                                    {:else}
                                        Each line is rolled separately later; none, one, or more could happen. Bar
                                        length is approximate per-branch chance out of 100%.
                                    {/if}
                                </p>
                                <ul class="max-h-[9rem] space-y-2 overflow-y-auto pr-1">
                                    {#each cascadePreview.rows as row (`${row.targetId}-${row.delayLabel}`)}
                                        <li class="flex flex-col gap-1">
                                            <div class="flex items-start justify-between gap-2 text-sm">
                                                <span class="truncate font-medium text-gray-100" title={row.targetName}
                                                    >{row.targetName}</span
                                                >
                                                <span class="shrink-0 text-right text-xs text-gray-400 tabular-nums">
                                                    {row.delayLabel}
                                                    <span class="text-gray-500"> · </span>
                                                    {row.weightLabel}
                                                </span>
                                            </div>
                                            <div class="h-1.5 overflow-hidden rounded bg-gray-700" aria-hidden="true">
                                                <div
                                                    class="h-full rounded bg-amber-600/90"
                                                    style="width: {Math.min(100, Math.max(0, row.barPercent))}%"
                                                ></div>
                                            </div>
                                        </li>
                                    {/each}
                                </ul>
                                <p class="text-xs leading-snug text-gray-500">
                                    Follow-ups resolve in simulation when due; this is the scenario layout, not a
                                    guarantee of what will fire.
                                </p>
                            </div>
                        {/if}
                    </div>
                {/if}

                <div class="flex items-center justify-between gap-4 pt-4">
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
                        bind:this={acknowledgeButton}
                        type="button"
                        data-testid="event-acknowledge"
                        onclick={handleClose}
                        class="px-6 py-2 {themeButton} shrink-0 rounded font-medium ring-2 ring-white/40 ring-offset-2 ring-offset-gray-800"
                    >
                        Acknowledge
                    </button>
                </div>
            </div>
        </div>
    </div>
{/if}

<script lang="ts">
    import type { ActiveEvent } from '$lib/game/types';
    import { formatGameDate } from '$lib/stores/gameState';
    import { getBlackSwanEventImagePath } from '$lib/client/eventImages';
    import { speak, cancel } from 'multiplayer-framework/shared';
    import { audioSystem, getBlackSwanSoundForEvent, playSoundSafe } from '$lib/client/audio';

    let { event = null, onClose = () => {} }: { event?: ActiveEvent | null, onClose?: () => void } = $props();

    let eventImageLoadFailed = $state(false);
    let lastSpokenEventId = $state<string | null>(null);

    $effect(() => {
        const id = event?.id;
        if (id != null) eventImageLoadFailed = false;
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
</script>

{#if event}
    <div
        class="fixed inset-0 bg-black/45 backdrop-none-sm flex items-center justify-center z-50"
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

                <div class="flex items-center gap-4">
                    <div>
                        <span class="text-sm text-gray-400">Severity: </span>
                        <span class="text-lg font-semibold {getSeverityColor(event.severity)}">
                            {getSeverityStars(event.severity)}
                        </span>
                    </div>
                    <div>
                        <span class="text-sm text-gray-400">Date: </span>
                        <span class="text-gray-300">{formatGameDate(event.startDate)}</span>
                    </div>
                </div>

                {#if event.appliedEffects && event.appliedEffects.length > 0}
                    <div>
                        <h4 class="text-sm font-semibold text-gray-400 mb-2">Effects:</h4>
                        <ul
                            class="list-disc list-inside space-y-1 text-sm text-gray-300 max-h-[7.5rem] overflow-y-auto pr-2"
                        >
                            {#each event.appliedEffects as effect}
                                <li>{effect.description}</li>
                            {/each}
                        </ul>
                    </div>
                {/if}

                <div class="flex justify-end pt-4">
                    <button
                        onclick={handleClose}
                        class="px-6 py-2 {themeButton} rounded font-medium"
                    >
                        Acknowledge
                    </button>
                </div>
            </div>
        </div>
    </div>
{/if}


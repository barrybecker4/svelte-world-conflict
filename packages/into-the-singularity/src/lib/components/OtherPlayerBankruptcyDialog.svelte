<script lang="ts">
    import type { GameEvent } from '$lib/game/types';

    let {
        event = null,
        onClose = () => {},
        macro = null,
        formatCurrency = null
    }: {
        event?: GameEvent | null;
        onClose?: () => void;
        macro?: { monetaryStandard?: string } | null;
        formatCurrency?: ((amount: number) => string) | null;
    } = $props();
    const companyName = $derived(event?.companyName ?? 'Unknown');
</script>

{#if event && event.type === 'company_bankrupt'}
    <div
        class="fixed inset-0 z-[2000] bg-black/45 backdrop-none-sm flex items-center justify-center"
        onclick={onClose}
        onkeydown={(e) => e.key === 'Escape' && onClose()}
        role="button"
        tabindex="0"
        aria-label="Close dialog"
    >
        <div
            class="bg-gray-800 rounded-lg p-8 max-w-md w-full mx-4 border-4 border-red-600 shadow-2xl"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="other-bankruptcy-title"
            tabindex="0"
        >
            <div class="flex items-center justify-between mb-6">
                <div class="flex items-center gap-3">
                    <div class="text-5xl">💀</div>
                    <h2 id="other-bankruptcy-title" class="text-2xl font-bold text-red-400">Company Bankrupt</h2>
                </div>
                <button
                    onclick={onClose}
                    class="text-gray-400 hover:text-white text-3xl font-bold transition-colors"
                    aria-label="Close"
                >
                    &times;
                </button>
            </div>
            <p class="text-gray-300 text-lg">
                <span class="font-semibold text-white">{companyName}</span> has gone bankrupt and is out of the game.
            </p>
            <p class="text-sm text-gray-400 mt-4">This event has been added to the Events log.</p>
            <div class="mt-6 flex justify-end">
                <button
                    type="button"
                    class="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white font-medium rounded transition-colors"
                    onclick={onClose}
                >
                    OK
                </button>
            </div>
        </div>
    </div>
{/if}

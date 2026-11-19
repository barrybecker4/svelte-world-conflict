<script lang="ts">
    import type { GameEvent } from '#lib/game/types.js';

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
        class="backdrop-none-sm fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/45"
        onclick={onClose}
        onkeydown={e => e.key === 'Escape' && onClose()}
        role="button"
        tabindex="0"
        aria-label="Close dialog"
    >
        <div
            class="mx-4 w-full max-w-md rounded-lg border-4 border-red-600 bg-gray-800 p-8 shadow-2xl"
            onclick={e => e.stopPropagation()}
            onkeydown={e => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="other-bankruptcy-title"
            tabindex="0"
        >
            <div class="mb-6 flex items-center justify-between">
                <div class="flex items-center gap-3">
                    <div class="text-5xl">💀</div>
                    <h2 id="other-bankruptcy-title" class="text-2xl font-bold text-red-400">Company Bankrupt</h2>
                </div>
                <button
                    onclick={onClose}
                    class="text-3xl font-bold text-gray-400 transition-colors hover:text-white"
                    aria-label="Close"
                >
                    &times;
                </button>
            </div>
            <p class="text-lg text-gray-300">
                <span class="font-semibold text-white">{companyName}</span> has gone bankrupt and is out of the game.
            </p>
            <p class="mt-4 text-sm text-gray-400">This event has been added to the Events log.</p>
            <div class="mt-6 flex justify-end">
                <button
                    type="button"
                    class="rounded bg-gray-700 px-4 py-2 font-medium text-white transition-colors hover:bg-gray-600"
                    onclick={onClose}
                >
                    OK
                </button>
            </div>
        </div>
    </div>
{/if}

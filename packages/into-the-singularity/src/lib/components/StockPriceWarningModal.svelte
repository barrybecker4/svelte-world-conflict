<script lang="ts">
    import type { GameEvent } from '#lib/game/types.js';

    let {
        event = null,
        onClose = () => {},
        isBitcoinStandard = false
    }: { event?: GameEvent | null; onClose?: () => void; isBitcoinStandard?: boolean } = $props();

    let acknowledgeButton = $state<HTMLButtonElement | null>(null);

    $effect(() => {
        if (!event || event.type !== 'share_price_warning') return;
        queueMicrotask(() => acknowledgeButton?.focus());
    });
</script>

{#if event && event.type === 'share_price_warning'}
    <div
        class="backdrop-none-sm fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/45"
        onclick={onClose}
        onkeydown={e => e.key === 'Escape' && onClose()}
        role="presentation"
    >
        <div
            class="mx-4 w-full max-w-2xl rounded-lg border-4 border-amber-500 bg-gray-800 p-8 shadow-2xl"
            onclick={e => e.stopPropagation()}
            onkeydown={e => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="stock-warning-title"
            tabindex="-1"
        >
            <div class="mb-6 flex items-center justify-between">
                <div class="flex items-center gap-3">
                    <div class="text-5xl">!</div>
                    <h2 id="stock-warning-title" class="text-3xl font-bold text-amber-400">Stock Price Warning</h2>
                </div>
                <button
                    onclick={onClose}
                    class="text-3xl font-bold text-gray-400 transition-colors hover:text-white"
                    aria-label="Close"
                >
                    x
                </button>
            </div>

            <div class="space-y-6">
                <div class="bg-opacity-30 rounded-lg border border-amber-700 bg-amber-900 p-4">
                    <p class="text-xl font-semibold text-amber-200">
                        {event.description ??
                            (isBitcoinStandard
                                ? "Nominal BTC/share has fallen far below its deflation-adjusted reference. That can reflect Bitcoin's purchasing power, not only operations; sustained lows increase delisting risk."
                                : "Your company's stock has dropped below $1. Prolonged lows increase bankruptcy risk.")}
                    </p>
                </div>

                <div class="rounded-lg bg-gray-700 p-5">
                    <h3 class="mb-3 text-lg font-semibold text-gray-300">Consider these mitigation strategies:</h3>
                    <ul class="space-y-3 text-gray-300">
                        <li class="flex gap-2">
                            <span class="font-bold text-amber-400">1.</span>
                            <span>
                                <strong>Stock buybacks:</strong>
                                {#if isBitcoinStandard}
                                    Use surplus profits to buy back company shares; under the Bitcoin standard, buybacks
                                    are a key way to preserve shareholder value.
                                {:else}
                                    Use cash to buy back company shares, reducing shares outstanding and raising the
                                    price per share.
                                {/if}
                            </span>
                        </li>
                        <li class="flex gap-2">
                            <span class="font-bold text-amber-400">2.</span>
                            <span
                                ><strong>Sell parts of the company:</strong> Offer a business unit sale to other players to
                                raise cash and reduce costs.</span
                            >
                        </li>
                        <li class="flex gap-2">
                            <span class="font-bold text-amber-400">3.</span>
                            <span
                                ><strong>Review expense allocations:</strong> Visit the Allocate page and consider cuts to
                                R&D, marketing, engineering, and manufacturing if they exceed your revenue.</span
                            >
                        </li>
                    </ul>
                </div>

                <div class="flex justify-end pt-4">
                    <button
                        bind:this={acknowledgeButton}
                        type="button"
                        data-testid="event-acknowledge"
                        onclick={onClose}
                        class="rounded-lg bg-amber-600 px-8 py-3 text-lg font-semibold ring-2 ring-amber-200/50 ring-offset-2 ring-offset-gray-800 transition-colors hover:bg-amber-700"
                    >
                        Acknowledge
                    </button>
                </div>
            </div>
        </div>
    </div>
{/if}

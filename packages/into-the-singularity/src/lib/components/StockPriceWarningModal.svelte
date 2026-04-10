<script lang="ts">
    import type { GameEvent } from '$lib/game/types';

    let {
        event = null,
        onClose = () => {},
        isBitcoinStandard = false
    }: { event?: GameEvent | null; onClose?: () => void; isBitcoinStandard?: boolean } = $props();
</script>

{#if event && event.type === 'share_price_warning'}
    <div
        class="fixed inset-0 z-[2000] bg-black/45 backdrop-none-sm flex items-center justify-center"
        onclick={onClose}
        onkeydown={(e) => e.key === 'Escape' && onClose()}
        role="button"
        tabindex="0"
        aria-label="Close dialog"
    >
        <div
            class="bg-gray-800 rounded-lg p-8 max-w-2xl w-full mx-4 border-4 border-amber-500 shadow-2xl"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="stock-warning-title"
            tabindex="0"
        >
            <div class="flex items-center justify-between mb-6">
                <div class="flex items-center gap-3">
                    <div class="text-5xl">!</div>
                    <h2 id="stock-warning-title" class="text-3xl font-bold text-amber-400">Stock Price Warning</h2>
                </div>
                <button
                    onclick={onClose}
                    class="text-gray-400 hover:text-white text-3xl font-bold transition-colors"
                    aria-label="Close"
                >
                    x
                </button>
            </div>

            <div class="space-y-6">
                <div class="bg-amber-900 bg-opacity-30 border border-amber-700 rounded-lg p-4">
                    <p class="text-xl text-amber-200 font-semibold">
                        {event.description ??
                            (isBitcoinStandard
                                ? "Nominal BTC/share has fallen far below its deflation-adjusted reference. That can reflect Bitcoin's purchasing power, not only operations; sustained lows increase delisting risk."
                                : "Your company's stock has dropped below $1. Prolonged lows increase bankruptcy risk.")}
                    </p>
                </div>

                <div class="bg-gray-700 rounded-lg p-5">
                    <h3 class="text-lg font-semibold mb-3 text-gray-300">Consider these mitigation strategies:</h3>
                    <ul class="space-y-3 text-gray-300">
                        <li class="flex gap-2">
                            <span class="text-amber-400 font-bold">1.</span>
                            <span>
                                <strong>Stock buybacks:</strong>
                                {#if isBitcoinStandard}
                                    Use surplus profits to buy back company shares; under the Bitcoin standard, buybacks are a key way to preserve shareholder value.
                                {:else}
                                    Use cash to buy back company shares, reducing shares outstanding and raising the price per share.
                                {/if}
                            </span>
                        </li>
                        <li class="flex gap-2">
                            <span class="text-amber-400 font-bold">2.</span>
                            <span><strong>Sell parts of the company:</strong> Offer a business unit sale to other players to raise cash and reduce costs.</span>
                        </li>
                        <li class="flex gap-2">
                            <span class="text-amber-400 font-bold">3.</span>
                            <span><strong>Review expense allocations:</strong> Visit the Allocate page and consider cuts to R&D, marketing, engineering, and manufacturing if they exceed your revenue.</span>
                        </li>
                    </ul>
                </div>

                <div class="flex justify-end pt-4">
                    <button
                        onclick={onClose}
                        class="px-8 py-3 bg-amber-600 hover:bg-amber-700 rounded-lg font-semibold text-lg transition-colors"
                    >
                        Acknowledge
                    </button>
                </div>
            </div>
        </div>
    </div>
{/if}

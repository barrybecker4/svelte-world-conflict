<script lang="ts">
    import { tick } from 'svelte';
    import { getDilemmaById } from '#lib/core/dilemmaBank.js';
    import { isWouldYouRatherPrompt, WOULD_YOU_RATHER_HINT } from '#lib/core/promptFormat.js';
    import { askHeadline } from '#lib/game/askHeadline.js';
    import type { Player } from '#lib/game/types.js';

    interface Props {
        hand: string[];
        replyText: string;
        otherPlayers: Player[];
        busy: boolean;
        onAsk: (dilemmaId: string, targetSlot: number) => void;
    }

    let { hand, replyText, otherPlayers, busy, onAsk }: Props = $props();

    let selected = $state<string | null>(null);

    const soleTarget = $derived(otherPlayers.length === 1 ? otherPlayers[0]! : null);
    const headline = $derived(askHeadline(soleTarget?.name ?? null, hand.length));

    function promptFor(id: string): string {
        return getDilemmaById(id)?.prompt ?? id;
    }

    /** Opening a card near the bottom of a phone would otherwise leave the player buttons off screen. */
    async function openCard(id: string, card: HTMLElement) {
        selected = id;
        await tick();
        card.parentElement?.scrollIntoView({ block: 'nearest' });
    }

    function ask(event: MouseEvent, dilemmaId: string, targetSlot: number) {
        // Opening a card can scroll a player button under the pointer, so a double tap must not ask.
        if (event.detail > 1) return;
        onAsk(dilemmaId, targetSlot);
    }
</script>

<section class="ask" data-testid="action-panel">
    <div role="status">
        <p class="kicker">Your turn</p>
        <h2 data-testid="ask-headline">
            {headline.before}<span class="reply" data-testid="my-reply">{replyText}</span>{headline.after}
        </h2>
    </div>
    <p class="rule">Guess right and the card leaves your hand. Guess wrong and you swap it for a new one.</p>

    <ul class="hand" data-testid="your-hand">
        {#each hand as id (id)}
            {@const prompt = promptFor(id)}
            {@const open = selected === id}
            <li class={{ open }}>
                <button
                    type="button"
                    class={['card', { selected: open }]}
                    aria-expanded={open}
                    disabled={busy}
                    data-testid="hand-card"
                    onclick={event => openCard(id, event.currentTarget)}
                >
                    {prompt}
                </button>
                {#if open}
                    <div class="who">
                        {#if isWouldYouRatherPrompt(prompt)}
                            <p class="format-hint" data-testid="would-you-rather-hint">{WOULD_YOU_RATHER_HINT}</p>
                        {/if}
                        {#if !soleTarget}
                            <p class="who-label">Who would say {replyText}? Tap to ask.</p>
                        {/if}
                        <div class="targets">
                            {#each otherPlayers as player (player.slotIndex)}
                                <button
                                    type="button"
                                    class="target"
                                    disabled={busy}
                                    aria-label="Ask {player.name}"
                                    data-testid="ask-player-{player.slotIndex}"
                                    onclick={event => ask(event, id, player.slotIndex)}
                                >
                                    {soleTarget ? `Ask ${player.name}` : player.name}
                                </button>
                            {/each}
                        </div>
                    </div>
                {/if}
            </li>
        {/each}
    </ul>
</section>

<style>
    .ask {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        padding-top: 0.75rem;
    }
    p,
    h2 {
        margin: 0;
    }
    .kicker {
        margin-bottom: 0.3rem;
        font-size: 0.95rem;
        font-weight: 600;
        color: #d4d4d8;
    }
    h2 {
        font-size: clamp(1.7rem, 1.2rem + 2.2vw, 2.35rem);
        font-weight: 700;
        line-height: 1.15;
        letter-spacing: -0.015em;
        color: #fafafa;
        overflow-wrap: anywhere;
        text-wrap: balance;
    }
    .reply {
        color: var(--game-accent-soft, #fbbf24);
    }
    .rule {
        font-size: 1.05rem;
        line-height: 1.45;
        color: #cbd5e1;
    }
    .hand {
        list-style: none;
        margin: 0.35rem 0 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    li {
        scroll-margin: 1rem;
        background: #18181b;
        border: 2px solid #3f3f46;
        border-radius: 14px;
    }
    li.open {
        border-color: var(--game-accent-soft, #fbbf24);
        background: color-mix(in srgb, var(--game-accent, #f59e0b) 14%, #18181b);
    }
    .card {
        display: block;
        width: 100%;
        min-height: 44px;
        padding: 1.05rem 1.2rem;
        background: transparent;
        border: 0;
        border-radius: 12px;
        color: #f8fafc;
        font: inherit;
        font-size: 1.1rem;
        line-height: 1.45;
        text-align: left;
        cursor: pointer;
        touch-action: manipulation;
    }
    .card:hover:not(:disabled, .selected) {
        background: rgb(255 255 255 / 0.04);
    }
    .who {
        display: flex;
        flex-direction: column;
        gap: 0.6rem;
        padding: 0 1.2rem 1.2rem;
    }
    .who-label {
        font-size: 1.05rem;
        font-weight: 700;
        color: #fef3c7;
    }
    .format-hint {
        font-size: 0.9rem;
        color: #d4d4d8;
    }
    .targets {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
    }
    .target {
        max-width: 100%;
        min-height: 46px;
        padding: 0.5rem 1.1rem;
        background: var(--game-accent-soft, #fbbf24);
        border: 0;
        border-radius: 10px;
        color: #1c1403;
        font: inherit;
        font-size: 1.05rem;
        font-weight: 700;
        overflow-wrap: anywhere;
        cursor: pointer;
        touch-action: manipulation;
    }
    .target:hover:not(:disabled) {
        background: #fcd34d;
    }
    .card:disabled,
    .target:disabled {
        cursor: not-allowed;
    }
    .target:disabled {
        opacity: 0.5;
    }
</style>

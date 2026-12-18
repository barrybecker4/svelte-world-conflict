<script lang="ts">
    import Button from '../ui/Button.svelte';
    import IconButton from '../ui/IconButton.svelte';
    import Modal from '../ui/Modal.svelte';
    import { SOURCE_REPO_URL } from '../../constants/urls';
    import type { Snippet } from 'svelte';
    import type { TutorialCard } from '../../types';

    interface Props {
        tutorialCards: TutorialCard[];
        gameTitle?: string;
        subtitle?: string;
        userName?: string;
        version?: string;
        creditsLink?: string;
        /** SvelteKit `$app/paths` `base` so `/tutorial/…` resolves when the app uses a path prefix. */
        assetBase?: string;
        /** Named `legalFooter` to avoid forwarding to nested Modal's `footer` snippet. */
        legalFooter?: Snippet;
        oncomplete?: () => void;
        onclose?: () => void;
    }

    let {
        tutorialCards,
        gameTitle = '',
        subtitle,
        userName,
        version,
        creditsLink,
        assetBase = '',
        legalFooter,
        oncomplete,
        onclose
    }: Props = $props();

    function resolveImageSrc(url: string): string {
        if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
            return url;
        }
        if (assetBase && url.startsWith('/')) {
            return `${assetBase}${url}`;
        }
        return url;
    }

    let currentCard = $state(0);
    let isOpen = $state(true);
    /** Only animate after the user navigates, so the first card is never stuck at opacity 0. */
    let hasNavigated = $state(false);

    const totalCards = $derived(tutorialCards.length);
    const currentTutorial = $derived(tutorialCards[currentCard]);
    const isLastCard = $derived(currentCard === totalCards - 1);
    const isFirstCard = $derived(currentCard === 0);
    const hasCards = $derived(totalCards > 0);

    function goToCard(index: number) {
        hasNavigated = true;
        currentCard = index;
    }

    function nextCard() {
        goToCard((currentCard + 1) % totalCards);
    }

    function prevCard() {
        goToCard((currentCard - 1 + totalCards) % totalCards);
    }

    function complete() {
        oncomplete?.();
        isOpen = false;
    }

    function handleClose() {
        onclose?.();
        complete();
    }
</script>

{#snippet copyrightNotice()}
    <div class="copyright-notice">
        <p>
            Copyright (C) 2025–2026 Barry G Becker. Licensed under AGPL-3.0-only.
            <a
                href={SOURCE_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="instructions-source-code-link"
            >
                Source
            </a>
        </p>
    </div>
{/snippet}

<Modal {isOpen} showHeader={false} width="min(1000px, calc(100vw - 2rem))" onclose={handleClose}>
    {#snippet children()}
        <div class="tutorial-container" data-testid="instructions-modal">
            <div class="tutorial-header" data-drag-handle>
                {#if gameTitle}
                    <h1>{gameTitle}</h1>
                {/if}
                {#if subtitle}
                    <p class="subtitle">{subtitle}</p>
                {/if}

                {#if userName || version || creditsLink}
                    <div class="user-info">
                        {#if userName}
                            <span>User: {userName}</span>
                        {/if}
                        {#if version}
                            <span>Version: {version}</span>
                        {/if}
                        {#if creditsLink}
                            <a href={creditsLink} target="_blank" rel="noopener noreferrer"> Credits </a>
                        {/if}
                    </div>
                {/if}

                <div class="close-button-wrapper">
                    <IconButton
                        variant="default"
                        size="lg"
                        title="Close"
                        onclick={handleClose}
                        data-testid="instructions-close-btn"
                    >
                        ✕
                    </IconButton>
                </div>
            </div>

            {#if hasCards && currentTutorial}
                <div class="nav-button-wrapper prev">
                    <IconButton variant="primary" size="lg" disabled={isFirstCard} title="Previous" onclick={prevCard}>
                        <span class="chevron chevron-left">◀</span>
                    </IconButton>
                </div>

                {#if !isLastCard}
                    <div class="nav-button-wrapper next">
                        <IconButton variant="primary" size="lg" title="Next" onclick={nextCard}>
                            <span class="chevron chevron-right">▶</span>
                        </IconButton>
                    </div>
                {/if}

                <!-- All cards share one grid cell so the dialog keeps the tallest card's size. -->
                <div class="tutorial-content card-stack">
                    {#each tutorialCards as card, i (i)}
                        <div
                            class="tutorial-card"
                            class:has-image={!!card.image}
                            class:animate={hasNavigated}
                            class:inactive={i !== currentCard}
                            aria-hidden={i !== currentCard}
                            inert={i !== currentCard}
                        >
                            <div class="card-header">
                                <h2>{card.title}</h2>
                                {#if card.icon}
                                    <div class="icon" aria-hidden="true">{card.icon}</div>
                                {/if}
                            </div>

                            <div class="card-body">
                                <ul class="card-content">
                                    {#each card.content as item}
                                        <li>{@html item}</li>
                                    {/each}
                                </ul>

                                {#if card.image}
                                    <div class="card-image">
                                        <img src={resolveImageSrc(card.image)} alt={card.imageAlt ?? 'Illustration'} />
                                    </div>
                                {/if}
                            </div>
                        </div>
                    {/each}
                </div>

                <div class="bottom-box">
                    <!-- Slide indicator dots -->
                    <div class="slide-dots">
                        {#each tutorialCards as card, i (i)}
                            <button
                                type="button"
                                class="dot"
                                class:active={currentCard === i}
                                aria-label={`Go to slide ${i + 1}: ${card.title}`}
                                aria-current={currentCard === i ? 'step' : undefined}
                                title={card.title}
                                data-testid="instructions-dot"
                                onclick={() => goToCard(i)}
                            ></button>
                        {/each}
                    </div>

                    <!-- Space is reserved on every card so reaching the last one does not grow the dialog. -->
                    <div class="button-wrapper" class:reserved={!isLastCard} inert={!isLastCard}>
                        <Button variant="primary" size="lg" title="Got it" onclick={complete}>Got it!</Button>
                    </div>

                    {@render copyrightNotice()}
                    {#if legalFooter}
                        <div class="instructions-legal-footer">
                            {@render legalFooter()}
                        </div>
                    {/if}
                </div>
            {:else}
                <div class="tutorial-content">
                    <div class="tutorial-card">
                        <div class="card-header">
                            <h2>Welcome to {gameTitle || 'the Game'}</h2>
                        </div>
                        <div class="card-body">
                            <p>Ready to start playing!</p>
                        </div>
                    </div>
                </div>
                <div class="bottom-box">
                    <div class="start-button-wrapper">
                        <Button variant="primary" size="lg" title="Got it" onclick={complete}>Got it!</Button>
                    </div>
                    {@render copyrightNotice()}
                    {#if legalFooter}
                        <div class="instructions-legal-footer">
                            {@render legalFooter()}
                        </div>
                    {/if}
                </div>
            {/if}
        </div>
    {/snippet}
</Modal>

<style>
    .tutorial-container {
        position: relative;
        width: 90%;
        padding: 1.25rem;
        margin: 0 auto;
    }

    .tutorial-header {
        text-align: center;
        margin-bottom: 1rem;
        position: relative;
    }

    .tutorial-header h1 {
        font-size: 3rem;
        font-weight: bold;
        background: linear-gradient(135deg, #60a5fa, #a855f7, #ec4899, #f59e0b);
        background-size: 200% 200%;
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        margin-bottom: 0.25rem;
    }

    .subtitle {
        margin: 0.5rem 0 0;
        color: #9ca3af;
        font-size: 0.9rem;
    }

    .user-info {
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 1rem;
        margin-bottom: 0.5rem;
        font-size: 0.85rem;
        color: var(--text-tertiary);
    }

    .user-info span {
        color: #aaa;
    }

    .user-info a {
        color: #dde;
        text-decoration: none;
        padding: 0.25rem 0.6rem;
        border-radius: 6px;
        transition: all 0.2s ease;
    }

    .user-info a:hover {
        background: #444;
        color: #fff;
    }

    .tutorial-content {
        background: linear-gradient(135deg, rgba(15, 23, 42, 0.95), rgba(30, 41, 59, 0.9));
        border: 2px solid rgba(96, 165, 250, 0.3);
        border-radius: 16px;
        padding: 1.5rem;
        min-height: 300px;
        max-height: min(520px, 72vh);
        height: auto;
        backdrop-filter: blur(10px);
        overflow-x: hidden;
        overflow-y: auto;
        position: relative;
        box-shadow:
            0 8px 32px rgba(0, 0, 0, 0.4),
            0 0 0 1px rgba(96, 165, 250, 0.1) inset;
        transition: all 0.3s ease;
    }

    .tutorial-content:hover {
        border-color: rgba(96, 165, 250, 0.5);
        box-shadow:
            0 12px 40px rgba(0, 0, 0, 0.5),
            0 0 0 1px rgba(96, 165, 250, 0.2) inset;
    }

    .tutorial-card {
        min-height: 0;
    }

    .tutorial-card.animate {
        animation: fadeIn 0.4s ease-in-out;
    }

    .card-stack {
        display: grid;
    }

    .card-stack > .tutorial-card {
        grid-area: 1 / 1;
    }

    .tutorial-card.inactive {
        visibility: hidden;
        animation: none;
    }

    .button-wrapper.reserved {
        visibility: hidden;
    }

    @keyframes fadeIn {
        from {
            opacity: 0;
            transform: translateY(10px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    .card-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 1rem;
    }

    .card-header h2 {
        font-size: 1.25rem;
        color: var(--text-primary);
        margin: 0;
        text-shadow: 0 2px 4px rgba(0, 0, 0, 0.3);
    }

    .icon {
        font-size: 2rem;
        filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3));
        animation: float 2s ease-in-out infinite;
    }

    @keyframes float {
        0%,
        100% {
            transform: translateY(0);
        }
        50% {
            transform: translateY(-5px);
        }
    }

    .card-content {
        list-style: none;
        padding: 0;
        margin: 0;
    }

    .card-content li {
        margin-bottom: 0.6rem;
        padding-left: 1.25rem;
        position: relative;
        line-height: 1.4;
        color: var(--color-gray-200);
        font-size: 0.95rem;
    }

    .card-content li::before {
        content: '✦';
        color: #60a5fa;
        position: absolute;
        left: 0;
        font-weight: bold;
        text-shadow: 0 0 8px rgba(96, 165, 250, 0.5);
    }

    .card-content :global(a) {
        color: #60a5fa;
        text-decoration: underline;
    }

    .card-content :global(a:hover) {
        color: #93c5fd;
    }

    .card-body {
        display: flex;
        gap: 1.5rem;
        align-items: flex-start;
        flex-wrap: wrap;
    }

    .has-image .card-content {
        flex: 1 1 min(100%, 22rem);
        min-width: min(100%, 14rem);
    }

    .card-image {
        flex: 1 1 12rem;
        min-width: min(100%, 11rem);
        max-width: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .card-image img {
        max-width: 100%;
        height: auto;
        border-radius: 12px;
        border: 2px solid rgba(96, 165, 250, 0.3);
        box-shadow:
            0 8px 24px rgba(0, 0, 0, 0.4),
            0 0 0 1px rgba(96, 165, 250, 0.1) inset;
        display: block;
        object-fit: contain;
        transition: all 0.5s ease;
    }

    .card-image img:hover {
        border-color: rgba(96, 165, 250, 0.5);
        box-shadow:
            0 12px 32px rgba(0, 0, 0, 0.5),
            0 0 0 1px rgba(96, 165, 250, 0.2) inset;
        transform: scale(1.02);
    }

    .close-button-wrapper {
        position: absolute;
        top: 0;
        right: 0;
        padding: 0.25rem;
    }

    .close-button-wrapper :global(.icon-btn) {
        background: transparent;
        border: none;
        color: var(--text-tertiary);
        font-size: 1.5rem;
    }

    .close-button-wrapper :global(.icon-btn:hover) {
        background: rgba(255, 255, 255, 0.1);
        color: var(--text-primary);
    }

    .nav-button-wrapper {
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
        z-index: 10;
    }

    .nav-button-wrapper.prev {
        left: -40px;
    }

    .nav-button-wrapper.next {
        right: -40px;
    }

    .nav-button-wrapper :global(.icon-btn) {
        background: linear-gradient(135deg, rgba(59, 130, 246, 0.9), rgba(96, 165, 250, 0.8));
        backdrop-filter: blur(10px);
        box-shadow: 0 4px 16px rgba(59, 130, 246, 0.4);
        border: 1px solid rgba(96, 165, 250, 0.3);
        transition: all 0.3s ease;
    }

    .nav-button-wrapper :global(.chevron) {
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.75rem;
        line-height: 1;
        width: 100%;
        height: 100%;
        margin: 0;
        padding: 0;
        font-weight: 300;
    }

    .nav-button-wrapper :global(.icon-btn:hover:not(.icon-btn-disabled)) {
        background: linear-gradient(135deg, rgba(59, 130, 246, 1), rgba(96, 165, 250, 0.95));
        transform: scale(1.15);
        box-shadow: 0 6px 20px rgba(59, 130, 246, 0.6);
    }

    /* Mobile responsive adjustments */
    @media (max-width: 768px) {
        .nav-button-wrapper :global(.icon-btn-lg) {
            width: 40px;
            height: 40px;
            font-size: 1.2rem;
        }
    }

    .bottom-box {
        font-size: 1rem;
        padding: 0.75rem 2rem;
        text-align: center;
    }

    .copyright-notice {
        margin-top: 1.5rem;
        padding-top: 1rem;
        border-top: 1px solid rgba(148, 163, 184, 0.2);
        font-size: 0.75rem;
        color: var(--text-tertiary);
        line-height: 1.5;
    }

    .copyright-notice p {
        margin: 0.25rem 0;
    }

    .copyright-notice a {
        color: var(--game-accent-soft, #60a5fa);
        text-decoration: underline;
        margin-left: 0.25rem;
    }

    .copyright-notice a:hover {
        color: var(--text-primary, #f1f5f9);
    }

    .copyright-notice a:focus-visible {
        outline: 2px solid var(--game-accent-soft, #60a5fa);
        outline-offset: 2px;
    }

    .instructions-legal-footer {
        margin-top: 1rem;
        text-align: left;
    }

    .slide-dots {
        display: flex;
        justify-content: center;
        gap: 0.25rem;
    }

    /* 10px dot centred in a 24px hit target. */
    .dot {
        width: 24px;
        height: 24px;
        padding: 0;
        border: none;
        border-radius: 50%;
        background: radial-gradient(circle, var(--border-light) 5px, transparent 5.5px);
        cursor: pointer;
        touch-action: manipulation;
        transition: all 0.2s ease;
    }

    .dot:hover:not(.active) {
        background: radial-gradient(circle, var(--text-tertiary) 5px, transparent 5.5px);
    }

    .dot:focus-visible {
        outline: 2px solid var(--game-accent-soft);
        outline-offset: 2px;
    }

    .dot.active {
        background: radial-gradient(circle, #a855f7 0, #60a5fa 6.5px, transparent 7px);
        filter: drop-shadow(0 0 6px rgba(96, 165, 250, 0.6));
    }

    .button-wrapper {
        margin-top: 1rem;
        display: flex;
        justify-content: center;
    }

    .start-button-wrapper {
        margin-top: 1rem;
        display: flex;
        justify-content: center;
    }
</style>

<script lang="ts">
    import { Panel } from 'shared-ui';
    import { ProgressMap, ToyBadge } from '#lib/components/index.js';
    import ModeChrome from '#lib/components/ModeChrome.svelte';
    import { CAMPAIGN_TUTORIAL_CARDS } from '#lib/tutorialContent.js';
</script>

<div class="page" data-testid="campaign-hub">
    <header class="hero">
        <div class="title-row">
            <ToyBadge />
            <h1>Solo campaign</h1>
            <ModeChrome
                gameTitle="Q-Day Campaign"
                tutorialCards={CAMPAIGN_TUTORIAL_CARDS}
                testid="campaign-mode-chrome"
            />
        </div>
        <p class="lede">
            Eight toy levels from Schnorr’s quantum problem to choosing a post-quantum fit. Progress stays in this
            browser.
        </p>
        <div class="links">
            <a href="/" data-testid="campaign-home-link">← Home</a>
            <a href="/lab" data-testid="campaign-lab-link">Lab catalog</a>
        </div>
    </header>

    <Panel>
        <ProgressMap />
    </Panel>
</div>

<style>
    .page {
        min-height: 100vh;
        max-width: 720px;
        margin: 0 auto;
        padding: 1rem 1rem 2.5rem;
    }
    .hero {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        margin-bottom: 1rem;
    }
    .title-row {
        display: flex;
        align-items: center;
        gap: 0.65rem;
    }
    h1 {
        margin: 0;
        font-size: 1.75rem;
        color: #ecfeff;
    }
    .lede {
        margin: 0;
        color: #94a3b8;
    }
    .links {
        display: flex;
        gap: 1rem;
        flex-wrap: wrap;
    }
    .links a {
        color: var(--game-accent-300);
        font-weight: 600;
        min-height: 44px;
        display: inline-flex;
        align-items: center;
        text-decoration: none;
    }
    .links a:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
</style>

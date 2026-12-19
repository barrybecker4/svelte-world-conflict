<script lang="ts">
    import { CollapsibleSidePanel, Panel } from 'shared-ui';
    import { ProgressMap, ToyBadge } from '#lib/components/index.js';
    import ModeChrome from '#lib/components/ModeChrome.svelte';
    import { CAMPAIGN_TUTORIAL_CARDS } from '#lib/tutorialContent.js';

    let sidePanelOpen = $state(false);
</script>

<div class="page" data-testid="campaign-hub">
    <CollapsibleSidePanel bind:open={sidePanelOpen} mainClass="qday-campaign-main">
        {#snippet panel()}
            <nav class="campaign-nav" data-testid="campaign-nav" aria-label="Solo campaign">
                <div class="title-row">
                    <h1>Solo campaign</h1>
                    <ToyBadge />
                </div>
                <p class="mode-label">Eight toy levels · progress stays in this browser</p>
                <p class="nav-blurb">
                    Eight toy levels from Schnorr’s quantum problem to choosing a post-quantum fit. Progress stays in
                    this browser.
                </p>
                <div class="links">
                    <a href="/" data-testid="campaign-home-link">← Home</a>
                    <a href="/lab" data-testid="campaign-lab-link">Lab catalog</a>
                </div>
                <div class="icon-buttons">
                    <ModeChrome
                        gameTitle="Q-Day Campaign"
                        tutorialCards={CAMPAIGN_TUTORIAL_CARDS}
                        testid="campaign-mode-chrome"
                    />
                </div>
            </nav>
        {/snippet}
        {#snippet main()}
            <div class="main-toy-label"><ToyBadge /></div>
            <Panel>
                <ProgressMap />
            </Panel>
        {/snippet}
    </CollapsibleSidePanel>
</div>

<style>
    .page {
        height: 100dvh;
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }
    .page :global(.qday-campaign-main) {
        overflow: auto;
        padding: 1rem 1.25rem 1.5rem;
    }
    @media (max-width: 1024px) {
        .page :global(.qday-campaign-main) {
            padding-top: calc(1rem + 44px + 0.5rem + env(safe-area-inset-top, 0px));
        }
    }
    .campaign-nav {
        padding: 1rem;
        color: #e5e7eb;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .title-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
    }
    h1 {
        margin: 0;
        font-size: 1.35rem;
        font-weight: 700;
        background: linear-gradient(135deg, var(--game-accent-200, #5eead4), var(--game-accent-500, #14b8a6));
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }
    .mode-label {
        margin: 0;
        font-size: 0.8rem;
        color: #94a3b8;
    }
    .nav-blurb {
        margin: 0;
        font-size: 0.84rem;
        color: #94a3b8;
        line-height: 1.45;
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
    .icon-buttons {
        display: flex;
        gap: 0.5rem;
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-top: 0.25rem;
        flex-wrap: wrap;
    }
    .main-toy-label {
        display: none;
    }
    @media (max-width: 1024px) {
        .main-toy-label {
            display: flex;
            margin-bottom: 0.75rem;
        }
    }
    .page :global(.qday-campaign-main .panel-base) {
        max-width: 720px;
    }
</style>

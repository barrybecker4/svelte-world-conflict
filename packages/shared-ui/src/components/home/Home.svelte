<script lang="ts">
    import type { Snippet } from 'svelte';
    import Button from '../ui/Button.svelte';
    import IconButton from '../ui/IconButton.svelte';
    import Panel from '../ui/Panel.svelte';
    import HomeQuickJoin from './HomeQuickJoin.svelte';

    const GAMES_LANDING_URL = 'https://barrybecker4.org/programming-projects/multiplayer-games.html';

    interface Props {
        gameTitle: string;
        tagline: string;
        titleGradient: string[];
        backgroundGradient?: string;
        /** URL path served from host app static, e.g. /images/home-bg.svg */
        backgroundImageSrc?: string;
        /** Number of currently open games; drives browse/configure CTA prominence. */
        openGamesCount?: number;
        onPlayLobby?: () => void;
        onConfigureNewGame?: () => void;
        onHowToPlay?: () => void;
        customJoinSection?: Snippet;
        onJoin?: (gameId: string) => Promise<void>;
        /** Status text under Quick Join while a join request is in flight. */
        joinLoadingText?: string;
        statsButton?: Snippet;
        statsModal?: Snippet;
    }

    let {
        gameTitle,
        tagline,
        titleGradient,
        backgroundGradient = 'linear-gradient(135deg, rgba(2, 6, 23, 0.67), rgba(15, 23, 42, 0.40))',
        backgroundImageSrc = '/images/home-bg.png',
        openGamesCount = 0,
        onPlayLobby,
        onConfigureNewGame,
        onHowToPlay,
        customJoinSection,
        onJoin,
        joinLoadingText = 'Joining game… this can take a few seconds.',
        statsButton,
        statsModal
    }: Props = $props();

    let joinError = $state<string | null>(null);
    let joining = $state(false);

    async function handleJoin({ gameId: id }: { gameId: string }) {
        joinError = null;
        if (!id) {
            joinError = 'Enter a game ID to join.';
            return;
        }
        if (joining) return;

        if (onJoin) {
            joining = true;
            try {
                await onJoin(id);
            } catch (err) {
                joinError = err instanceof Error ? err.message : 'Failed to join game';
            } finally {
                joining = false;
            }
        }
    }

    const titleGradientStyle = $derived(`linear-gradient(135deg, ${titleGradient.join(', ')})`);
    const hasOpenGames = $derived(openGamesCount > 0);
</script>

<div
    class="home-bg"
    data-testid="home-screen"
    style="--bg-gradient: {backgroundGradient}; --title-gradient: {titleGradientStyle}; --home-bg-src: url('{backgroundImageSrc}');"
>
    <div class="home-content">
        <Panel variant="glass" size="lg" blur={true} customClass="home-panel">
            <div class="back-to-games">
                <IconButton
                    variant="default"
                    size="sm"
                    href={GAMES_LANDING_URL}
                    title="Back to all games"
                    aria-label="Back to all games"
                    data-testid="back-to-games-btn"
                >
                    ←
                </IconButton>
            </div>

            <header class="hero">
                <h1>{gameTitle}</h1>
                <p class="tagline">{tagline}</p>
            </header>

            <div class="cta-actions">
                <Button
                    variant={hasOpenGames ? 'primary' : 'ghost'}
                    size="lg"
                    disabled={!hasOpenGames}
                    data-testid="browse-open-games-btn"
                    title={hasOpenGames ? undefined : 'No open games'}
                    onclick={() => onPlayLobby?.()}
                >
                    {hasOpenGames ? `Browse open games (${openGamesCount})` : 'Browse open games'}
                </Button>
                <Button
                    variant={hasOpenGames ? 'ghost' : 'primary'}
                    size="lg"
                    onclick={() => onConfigureNewGame?.()}
                >
                    Configure new game
                </Button>
                <Button variant="ghost" size="lg" onclick={() => onHowToPlay?.()}>How to play</Button>
            </div>

            {#if customJoinSection}
                {@render customJoinSection()}
            {:else}
                <HomeQuickJoin
                    error={joinError}
                    loading={joining}
                    loadingText={joinLoadingText}
                    buttonText={joining ? 'Joining…' : 'Join'}
                    onjoin={handleJoin}
                    showHeader={false}
                >
                    {#snippet headerActions()}
                        {#if statsButton}
                            {@render statsButton()}
                        {/if}
                    {/snippet}
                </HomeQuickJoin>
            {/if}
        </Panel>
    </div>
</div>

{#if statsModal}
    {@render statsModal()}
{/if}

<style>
    .home-bg {
        min-height: 100vh;
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 2.5rem 1rem;
        background-image: var(--bg-gradient), var(--home-bg-src);
        background-size: cover;
        background-position: center;
        background-repeat: no-repeat;
    }

    .home-content {
        width: min(980px, 100%);
    }

    :global(.home-panel) {
        position: relative;
        border-radius: 16px;
    }

    .back-to-games {
        position: absolute;
        top: var(--space-4);
        left: var(--space-4);
        z-index: 1;
    }

    .hero {
        text-align: center;
        margin-bottom: 1.5rem;
    }

    .hero h1 {
        margin: 0 0 0.5rem;
        font-size: clamp(2.25rem, 4.5vw, 3.5rem);
        font-weight: 800;
        letter-spacing: 0.02em;
        background: var(--title-gradient);
        background-size: 200% 200%;
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        text-shadow: 0 2px 10px rgba(0, 0, 0, 0.25);
    }

    .tagline {
        margin: 0;
        color: var(--text-secondary);
        line-height: 1.4;
    }

    .cta-actions {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 0.75rem;
        margin: 1.25rem 0 1.75rem;
    }

    .cta-actions :global(.btn-base) {
        width: 100%;
    }

    .cta-actions :global(.btn-primary) {
        box-shadow: 0 0 24px var(--game-accent-glow);
        border-radius: 8px;
        padding: 16px 24px;
        font-size: 1.05rem;
    }

    @media (max-width: 820px) {
        .cta-actions {
            grid-template-columns: 1fr;
        }
    }
</style>

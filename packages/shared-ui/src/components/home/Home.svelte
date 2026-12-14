<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { PlayWindowSchedule } from 'multiplayer-framework/shared';
    import Button from '../ui/Button.svelte';
    import BackToGamesLink from '../ui/BackToGamesLink.svelte';
    import Panel from '../ui/Panel.svelte';
    import HomeQuickJoin from './HomeQuickJoin.svelte';
    import HomeRoomCodeJoin from './HomeRoomCodeJoin.svelte';
    import PlayWindowBanner from '../playWindows/PlayWindowBanner.svelte';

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
        /**
         * Party-style primary CTA: join newest open lobby or create one.
         * When set, shown as the main button above browse/configure.
         */
        onPlayWithFriends?: () => void | Promise<void>;
        /** Label for {@link onPlayWithFriends}. */
        playWithFriendsLabel?: string;
        /** Join by short room code (party lobbies). */
        onJoinRoomCode?: (roomCode: string) => Promise<void>;
        customJoinSection?: Snippet;
        onJoin?: (gameId: string) => Promise<void>;
        /** Status text under Quick Join while a join request is in flight. */
        joinLoadingText?: string;
        /** When set, shows the next scheduled peak-play window on the home screen. */
        playWindowSchedule?: PlayWindowSchedule;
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
        onPlayWithFriends,
        playWithFriendsLabel = 'Play with friends',
        onJoinRoomCode,
        customJoinSection,
        onJoin,
        joinLoadingText = 'Joining game… this can take a few seconds.',
        playWindowSchedule,
        statsButton,
        statsModal
    }: Props = $props();

    let joinError = $state<string | null>(null);
    let joining = $state(false);
    let roomCodeError = $state<string | null>(null);
    let joiningRoomCode = $state(false);
    let quickPlayError = $state<string | null>(null);
    let quickPlaying = $state(false);

    async function handleJoin({ gameId: id }: { gameId: string }) {
        joinError = null;
        if (!id) {
            joinError = 'Enter a game ID to join.';
            return;
        }
        if (joining) return;

        if (!onJoin) {
            joinError = 'Join by game ID is not available.';
            return;
        }

        joining = true;
        try {
            await onJoin(id);
        } catch (err) {
            joinError = err instanceof Error ? err.message : 'Failed to join game';
        } finally {
            joining = false;
        }
    }

    async function handleRoomCodeJoin({ roomCode }: { roomCode: string }) {
        roomCodeError = null;
        if (!onJoinRoomCode || joiningRoomCode) return;
        joiningRoomCode = true;
        try {
            await onJoinRoomCode(roomCode);
        } catch (err) {
            roomCodeError = err instanceof Error ? err.message : 'Failed to join room';
        } finally {
            joiningRoomCode = false;
        }
    }

    async function handlePlayWithFriends() {
        quickPlayError = null;
        if (!onPlayWithFriends || quickPlaying) return;
        quickPlaying = true;
        try {
            await onPlayWithFriends();
        } catch (err) {
            quickPlayError = err instanceof Error ? err.message : 'Failed to start';
        } finally {
            quickPlaying = false;
        }
    }

    const titleGradientStyle = $derived(`linear-gradient(135deg, ${titleGradient.join(', ')})`);
    const hasOpenGames = $derived(openGamesCount > 0);
    const partyMode = $derived(!!onPlayWithFriends);
</script>

<div
    class="home-bg"
    data-testid="home-screen"
    style="--bg-gradient: {backgroundGradient}; --title-gradient: {titleGradientStyle}; --home-bg-src: url('{backgroundImageSrc}');"
>
    <div class="home-content">
        <Panel variant="glass" size="lg" blur={true} customClass="home-panel">
            <BackToGamesLink variant="overlay" />

            <header class="hero">
                <h1>{gameTitle}</h1>
                <p class="tagline">{tagline}</p>
            </header>

            {#if playWindowSchedule}
                <PlayWindowBanner schedule={playWindowSchedule} variant="home" />
            {/if}

            <div class="cta-actions" class:party-mode={partyMode}>
                {#if partyMode}
                    <Button
                        variant="primary"
                        size="lg"
                        disabled={quickPlaying}
                        loading={quickPlaying}
                        data-testid="play-with-friends-btn"
                        onclick={() => void handlePlayWithFriends()}
                    >
                        {playWithFriendsLabel}
                    </Button>
                {/if}
                <Button
                    variant={!partyMode && hasOpenGames ? 'primary' : 'ghost'}
                    size="lg"
                    disabled={!hasOpenGames}
                    data-testid="browse-open-games-btn"
                    title={hasOpenGames ? undefined : 'No open games'}
                    onclick={() => onPlayLobby?.()}
                >
                    {hasOpenGames ? `Browse open games (${openGamesCount})` : 'No open games yet'}
                </Button>
                <Button
                    variant={!partyMode && !hasOpenGames ? 'primary' : 'ghost'}
                    size="lg"
                    data-testid="configure-new-game-btn"
                    onclick={() => onConfigureNewGame?.()}
                >
                    {partyMode ? 'Host with options' : 'Configure new game'}
                </Button>
                <Button variant="ghost" size="lg" onclick={() => onHowToPlay?.()}>How to play</Button>
            </div>

            {#if quickPlayError}
                <p class="party-error" role="alert">{quickPlayError}</p>
            {/if}

            {#if onJoinRoomCode}
                <HomeRoomCodeJoin error={roomCodeError} loading={joiningRoomCode} onjoin={handleRoomCodeJoin} />
            {/if}

            {#if customJoinSection}
                {@render customJoinSection()}
            {:else if onJoin}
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
            {:else if statsButton}
                <div class="stats-only">
                    {@render statsButton()}
                </div>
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

    .cta-actions.party-mode {
        grid-template-columns: 1fr 1fr 1fr;
    }

    .cta-actions.party-mode :global([data-testid='play-with-friends-btn']) {
        grid-column: 1 / -1;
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

    .party-error {
        margin: -1rem 0 1rem;
        text-align: center;
        color: var(--text-error, #f87171);
        font-size: 0.9rem;
    }

    .stats-only {
        display: flex;
        justify-content: flex-end;
        margin-top: 0.5rem;
    }

    @media (max-width: 820px) {
        .cta-actions,
        .cta-actions.party-mode {
            grid-template-columns: 1fr;
        }

        .cta-actions.party-mode :global([data-testid='play-with-friends-btn']) {
            grid-column: auto;
        }
    }
</style>

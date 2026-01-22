<script lang="ts">
    import { goto } from '$app/navigation';
    import { Button, Panel, HomeQuickJoin } from 'shared-ui';
    import HistoricalStatsModal from '$lib/components/modals/HistoricalStatsModal.svelte';

    interface Props {
        onPlayLobby?: () => void;
        onConfigureNewGame?: () => void;
        onHowToPlay?: () => void;
    }

    let { onPlayLobby, onConfigureNewGame, onHowToPlay }: Props = $props();

    let joinError = $state<string | null>(null);
    let showStats = $state(false);

    async function handleJoin(event: CustomEvent<{ gameId: string }>) {
        joinError = null;
        const id = event.detail.gameId;
        if (!id) {
            joinError = 'Enter a game ID to join.';
            return;
        }
        await goto(`/game/${id}`);
    }
</script>

<div class="home-bg" data-testid="home-screen">
    <div class="home-content">
        <Panel variant="glass" size="lg" blur={true} customClass="home-panel">
            <header class="hero">
                <h1>Galactopoly™</h1>
                <p class="tagline">
                    Spacefaring property tycoons. Buy worlds. Build colonies. Outsmart rivals and dominate the galaxy’s
                    economy.
                </p>
            </header>

            <div class="cta-row">
                <Button variant="primary" size="lg" onclick={() => onPlayLobby?.()}>
                    Play (Lobby)
                </Button>
                <Button variant="secondary" size="lg" onclick={() => onConfigureNewGame?.()}>
                    Configure New Game
                </Button>
                <Button variant="ghost" size="lg" onclick={() => onHowToPlay?.()}>
                    How to play
                </Button>
            </div>

            <HomeQuickJoin
                error={joinError}
                on:join={handleJoin}
            >
                {#snippet headerActions()}
                    <Button variant="ghost" size="sm" onclick={() => (showStats = true)}>
                        Historical stats
                    </Button>
                {/snippet}
            </HomeQuickJoin>
        </Panel>
    </div>
</div>

<HistoricalStatsModal bind:isOpen={showStats} />

<style>
    .home-bg {
        min-height: 100vh;
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 2.5rem 1rem;
        background-image:
            linear-gradient(135deg, rgba(2, 6, 23, 0.85), rgba(15, 23, 42, 0.65)),
            url('/images/home-bg.png');
        background-size: cover;
        background-position: center;
        background-repeat: no-repeat;
    }

    .home-content {
        width: min(980px, 100%);
    }

    :global(.home-panel) {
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
        background: linear-gradient(135deg, #60a5fa, #a855f7, #ec4899, #f59e0b);
        background-size: 200% 200%;
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        text-shadow: 0 2px 10px rgba(0, 0, 0, 0.25);
    }

    .tagline {
        margin: 0;
        color: #cbd5e1;
        line-height: 1.4;
    }

    .cta-row {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 0.75rem;
        margin: 1.25rem 0 1.5rem;
    }

    @media (max-width: 820px) {
        .cta-row {
            grid-template-columns: 1fr;
        }
    }
</style>


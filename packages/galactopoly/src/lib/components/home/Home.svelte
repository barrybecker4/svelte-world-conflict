<script lang="ts">
    import { goto } from '$app/navigation';
    import { Button, Panel } from 'shared-ui';
    import HistoricalStatsModal from '$lib/components/modals/HistoricalStatsModal.svelte';

    interface Props {
        onPlayLobby?: () => void;
        onConfigureNewGame?: () => void;
        onHowToPlay?: () => void;
    }

    let { onPlayLobby, onConfigureNewGame, onHowToPlay }: Props = $props();

    let joinGameId = $state('');
    let joinError = $state<string | null>(null);
    let showStats = $state(false);

    function normalizeGameId(input: string) {
        const trimmed = input.trim();
        if (!trimmed) return '';

        // Allow pasting a full URL or a /game/{id} path.
        const afterGame = trimmed.split('/game/').pop() ?? trimmed;
        const lastSegment = afterGame.split('/').filter(Boolean).pop() ?? afterGame;
        return lastSegment.trim();
    }

    async function handleJoin() {
        joinError = null;
        const id = normalizeGameId(joinGameId);
        if (!id) {
            joinError = 'Enter a game ID to join.';
            return;
        }
        await goto(`/game/${id}`);
    }

    function handleJoinKeydown(event: KeyboardEvent) {
        if (event.key === 'Enter') {
            event.preventDefault();
            handleJoin();
        }
    }
</script>

<div class="home-bg" data-testid="home-screen">
    <div class="home-content">
        <Panel variant="glass" size="lg" blur={true} customClass="home-panel">
            <header class="hero">
                <h1>Galactopoly</h1>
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

            <section class="quick-join">
                <div class="quick-join-header">
                    <h2>Quick Join</h2>
                    <Button variant="ghost" size="sm" onclick={() => (showStats = true)}>
                        Historical stats
                    </Button>
                </div>

                <div class="join-row">
                    <input
                        class="join-input"
                        bind:value={joinGameId}
                        placeholder="Enter game ID (or paste /game/...)"
                        onkeydown={handleJoinKeydown}
                        aria-label="Game ID"
                        inputmode="text"
                        autocomplete="off"
                    />
                    <Button variant="success" size="md" onclick={handleJoin}>Join</Button>
                </div>

                {#if joinError}
                    <div class="join-error" role="alert">{joinError}</div>
                {/if}
            </section>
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

    .quick-join {
        border-top: 1px solid rgba(148, 163, 184, 0.2);
        padding-top: 1.25rem;
    }

    .quick-join-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        margin-bottom: 0.75rem;
    }

    .quick-join h2 {
        margin: 0;
        font-size: 0.9rem;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: #94a3b8;
    }

    .join-row {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 0.75rem;
        align-items: center;
    }

    .join-input {
        width: 100%;
        padding: 0.85rem 1rem;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background: rgba(2, 6, 23, 0.35);
        color: #e2e8f0;
        font-size: 0.95rem;
    }

    .join-input:focus {
        outline: none;
        border-color: rgba(96, 165, 250, 0.7);
        box-shadow: 0 0 0 3px rgba(96, 165, 250, 0.2);
    }

    .join-error {
        margin-top: 0.75rem;
        color: #fca5a5;
        background: rgba(239, 68, 68, 0.12);
        border: 1px solid rgba(239, 68, 68, 0.3);
        padding: 0.6rem 0.75rem;
        border-radius: 10px;
    }

    @media (max-width: 820px) {
        .cta-row {
            grid-template-columns: 1fr;
        }

        .join-row {
            grid-template-columns: 1fr;
        }
    }
</style>


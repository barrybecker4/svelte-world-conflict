<script lang="ts">
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { Button, Panel } from 'shared-ui';
    import JoinGameDialog from '$lib/components/lobby/JoinGameDialog.svelte';
    import HistoricalStatsModal from '$lib/components/modals/HistoricalStatsModal.svelte';
    import { saveGameCreator, loadPlayerName } from '$lib/client/stores/clientStorage';
    import type { PlayerSetup } from '$lib/game/types';

    interface Props {
        onPlayLobby?: () => void;
        onConfigureNewGame?: () => void;
        onHowToPlay?: () => void;
    }

    let { onPlayLobby, onConfigureNewGame, onHowToPlay }: Props = $props();

    let joinGameId = $state('');
    let joinError = $state<string | null>(null);
    let joinLoading = $state(false);
    let showStats = $state(false);

    let showJoinDialog = $state(false);
    let pendingJoinGameId: string | null = $state(null);
    let pendingJoinSlotIndex: number | null = $state(null);
    let playerNameForDialog = $state('');

    // Avoid accessing localStorage during SSR.
    onMount(() => {
        playerNameForDialog = loadPlayerName() || '';
    });

    function normalizeGameId(input: string) {
        const trimmed = input.trim();
        if (!trimmed) return '';

        // Allow pasting a full URL or a /game/{id} path.
        const afterGame = trimmed.split('/game/').pop() ?? trimmed;
        const lastSegment = afterGame.split('/').filter(Boolean).pop() ?? afterGame;
        return lastSegment.trim();
    }

    function isRecord(value: unknown): value is Record<string, unknown> {
        return !!value && typeof value === 'object';
    }

    function getErrorMessageFromJson(value: unknown): string | null {
        if (!value || typeof value !== 'object') return null;

        if ('error' in value) {
            const { error } = value as { error?: unknown };
            if (typeof error === 'string' && error.trim()) return error;
        }

        if ('message' in value) {
            const { message } = value as { message?: unknown };
            if (typeof message === 'string' && message.trim()) return message;
        }

        return null;
    }

    async function handleJoin() {
        joinError = null;
        joinLoading = true;
        const id = normalizeGameId(joinGameId);
        if (!id) {
            joinError = 'Enter a game ID to join.';
            joinLoading = false;
            return;
        }

        if (!id.startsWith('its-')) {
            joinError = "Into the Singularity game IDs start with 'its-'.";
            joinLoading = false;
            return;
        }

        try {
            const response = await fetch(`/api/game/${id}`);
            const data: unknown = await response.json().catch(() => null);
            if (!response.ok) {
                throw new Error(getErrorMessageFromJson(data) ?? 'Failed to load game');
            }

            if (!isRecord(data)) throw new Error('Invalid game response');
            const status = typeof data.status === 'string' ? data.status : '';

            // If already active, just go straight in.
            if (status === 'ACTIVE') {
                await goto(`/game/${id}`);
                return;
            }

            if (status !== 'PENDING') {
                throw new Error('Game is not accepting new players');
            }

            const pendingConfiguration = isRecord(data.pendingConfiguration) ? data.pendingConfiguration : null;
            const playerSlots = pendingConfiguration && Array.isArray((pendingConfiguration as any).playerSlots)
                ? ((pendingConfiguration as any).playerSlots as Array<{ slotIndex: number; type: string }>)
                : [];
            const players = Array.isArray(data.players)
                ? (data.players as Array<{ slotIndex?: number }>)
                : [];

            const openSlots = playerSlots.filter((s) => {
                if (s?.type !== 'Open') return false;
                return !players.some((p) => p?.slotIndex === s.slotIndex);
            });

            if (openSlots.length === 0) {
                throw new Error('No open slots available in this game');
            }

            pendingJoinGameId = id;
            pendingJoinSlotIndex = openSlots[0].slotIndex;
            playerNameForDialog = loadPlayerName() || '';
            showJoinDialog = true;
        } catch (err) {
            joinError = err instanceof Error ? err.message : 'Failed to join game';
        } finally {
            joinLoading = false;
        }
    }

    function handleJoinKeydown(event: KeyboardEvent) {
        if (event.key === 'Enter') {
            event.preventDefault();
            handleJoin();
        }
    }

    async function handleJoinDialogSubmit(playerSetup: PlayerSetup) {
        if (!pendingJoinGameId || pendingJoinSlotIndex === null) return;

        joinError = null;
        joinLoading = true;
        const gameId = pendingJoinGameId;
        const slotIndex = pendingJoinSlotIndex;

        try {
            // Use company name as the player's display name for quick-join (avoids "Player" duplicates).
            const playerName = playerSetup?.companyName?.trim() ? playerSetup.companyName.trim() : 'Player';

            const response = await fetch(`/api/game/${gameId}/join`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerName,
                    playerSetup,
                    slotIndex
                })
            });

            const data: unknown = await response.json().catch(() => null);
            if (!response.ok) {
                throw new Error(getErrorMessageFromJson(data) ?? 'Failed to join game');
            }

            if (!isRecord(data)) throw new Error('Invalid join response');
            const playerId = typeof data.playerId === 'string' ? data.playerId : '';
            const playerSlotIndex = typeof data.playerSlotIndex === 'number' ? data.playerSlotIndex : slotIndex;

            saveGameCreator(gameId, {
                playerId,
                playerSlotIndex,
                playerName,
                isCreator: false
            });

            showJoinDialog = false;
            pendingJoinGameId = null;
            pendingJoinSlotIndex = null;

            await goto(`/game/${gameId}`);
        } catch (err) {
            joinError = err instanceof Error ? err.message : 'Failed to join game';
        } finally {
            joinLoading = false;
        }
    }

    function handleJoinDialogClose() {
        showJoinDialog = false;
        pendingJoinGameId = null;
        pendingJoinSlotIndex = null;
    }
</script>

<JoinGameDialog
    isOpen={showJoinDialog}
    playerName={playerNameForDialog}
    onsubmit={handleJoinDialogSubmit}
    onclose={handleJoinDialogClose}
/>

<div class="home-bg" data-testid="home-screen">
    <div class="home-content">
        <Panel variant="glass" size="lg" blur={true} customClass="home-panel">
            <header class="hero">
                <h1>Into the Singularity™</h1>
                <p class="tagline">
                    Build an AI-era company. Allocate resources. Navigate markets and black swans. Shape the future.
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
                    <div class="quick-join-title">
                        <h2>Quick Join</h2>
                    </div>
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
                    <Button variant="success" size="md" onclick={handleJoin} disabled={joinLoading}>
                        {joinLoading ? 'Joining…' : 'Join'}
                    </Button>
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
            linear-gradient(135deg, rgba(6, 3, 20, 0.82), rgba(15, 23, 42, 0.55)),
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
        background: linear-gradient(135deg, #a78bfa, #60a5fa, #22c55e, #f59e0b);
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
        align-items: baseline;
        justify-content: space-between;
        gap: 1rem;
        margin-bottom: 0.75rem;
    }

    .quick-join-title {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }

    .quick-join h2 {
        margin: 0;
        font-size: 0.9rem;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: #94a3b8;
    }

    .quick-join-hint {
        color: #94a3b8;
        font-size: 0.9rem;
    }

    .mono {
        font-family:
            ui-monospace,
            SFMono-Regular,
            Menlo,
            Monaco,
            Consolas,
            'Liberation Mono',
            'Courier New',
            monospace;
        color: #e2e8f0;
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
        border-color: rgba(167, 139, 250, 0.7);
        box-shadow: 0 0 0 3px rgba(167, 139, 250, 0.22);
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

        .quick-join-header {
            flex-direction: column;
            align-items: flex-start;
        }

        .join-row {
            grid-template-columns: 1fr;
        }
    }
</style>


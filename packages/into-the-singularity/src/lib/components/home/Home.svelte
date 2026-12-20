<script lang="ts">
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { page } from '$app/state';
    import { playPath, Home, Button } from 'shared-ui';
    import JoinGameDialog from '#lib/components/lobby/JoinGameDialog.svelte';
    import HistoricalStatsModal from '#lib/components/modals/HistoricalStatsModal.svelte';
    import { saveGameCreator, loadPlayerName } from '#lib/client/stores/clientStorage.js';
    import type { PlayerSetup } from '#lib/game/types.js';

    interface Props {
        openGamesCount?: number;
        onPlayLobby?: () => void;
        onConfigureNewGame?: () => void;
        onHowToPlay?: () => void;
    }

    let { openGamesCount = 0, onPlayLobby, onConfigureNewGame, onHowToPlay }: Props = $props();

    let joinGameId = $state('');
    let joinError = $state<string | null>(null);
    let joinLoading = $state(false);
    let showStats = $state(false);

    let showJoinDialog = $state(false);
    let pendingJoinGameId: string | null = $state(null);
    let pendingJoinSlotIndex: number | null = $state(null);
    let playerNameForDialog = $state('');

    onMount(() => {
        playerNameForDialog = loadPlayerName() || '';

        // Deep-link join (e.g. redirected from /game/[gameId]): prefill and open the join dialog
        const joinParam = page.url.searchParams.get('join');
        if (joinParam) {
            joinGameId = joinParam;
            handleJoin();
        }
    });

    function normalizeGameId(input: string) {
        const trimmed = input.trim();
        if (!trimmed) return '';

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
            const jsonPromise = response.json();
            const data: unknown = await jsonPromise.catch(() => null);
            if (!response.ok) {
                throw new Error(getErrorMessageFromJson(data) ?? 'Failed to load game');
            }

            if (!isRecord(data)) throw new Error('Invalid game response');
            const status = typeof data.status === 'string' ? data.status : '';

            if (status === 'ACTIVE') {
                await goto(playPath(id));
                return;
            }

            if (status !== 'PENDING') {
                throw new Error('Game is not accepting new players');
            }

            const pendingConfiguration = isRecord(data.pendingConfiguration) ? data.pendingConfiguration : null;
            const playerSlots =
                pendingConfiguration && Array.isArray((pendingConfiguration as any).playerSlots)
                    ? ((pendingConfiguration as any).playerSlots as Array<{ slotIndex: number; type: string }>)
                    : [];
            const players = Array.isArray(data.players) ? (data.players as Array<{ slotIndex?: number }>) : [];

            const openSlots = playerSlots.filter(s => {
                if (s?.type !== 'Open') return false;
                return !players.some(p => p?.slotIndex === s.slotIndex);
            });

            if (openSlots.length === 0) {
                throw new Error('No open slots available in this game');
            }

            pendingJoinGameId = id;
            pendingJoinSlotIndex = openSlots[0].slotIndex;
            playerNameForDialog = loadPlayerName() || '';
            showJoinDialog = true;
        } catch (error) {
            joinError = error instanceof Error ? error.message : 'Failed to join game';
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

            const jsonPromise = response.json();
            const data: unknown = await jsonPromise.catch(() => null);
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

            await goto(playPath(gameId));
        } catch (error) {
            joinError = error instanceof Error ? error.message : 'Failed to join game';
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

<Home
    gameTitle="Into the Singularity™"
    tagline="Navigate your company through AI, black swans, and the race to the Singularity."
    titleGradient={['#a78bfa', '#60a5fa', '#22c55e', '#f59e0b']}
    backgroundGradient="linear-gradient(135deg, rgba(6, 3, 20, 0.67), rgba(15, 23, 42, 0.40))"
    {openGamesCount}
    {onPlayLobby}
    {onConfigureNewGame}
    {onHowToPlay}
>
    {#snippet customJoinSection()}
        <section class="quick-join">
            <div class="quick-join-header">
                <div class="quick-join-title">
                    <h2>Quick Join</h2>
                </div>
                <Button variant="ghost" size="sm" onclick={() => (showStats = true)}>Historical stats</Button>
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
    {/snippet}

    {#snippet statsModal()}
        <HistoricalStatsModal bind:isOpen={showStats} />
    {/snippet}
</Home>

<style>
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
        .quick-join-header {
            flex-direction: column;
            align-items: flex-start;
        }

        .join-row {
            grid-template-columns: 1fr;
        }
    }
</style>

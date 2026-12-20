<script lang="ts">
    import { onMount, onDestroy, createEventDispatcher } from 'svelte';
    import { Button, CopyToClipboardButton, InviteLinkButton, buildGameInviteUrl } from 'shared-ui';
    import JoinGameDialog from '#lib/components/lobby/JoinGameDialog.svelte';
    import { joinGame } from '#lib/client/lobby/lobbyApi.js';
    import { loadPlayerName, saveGameCreator } from '#lib/client/stores/clientStorage.js';
    import { getDiscordInviteUrl } from '#lib/client/discordInvite.js';
    import type { PendingGameConfiguration, PlayerRecord, PlayerSetup, PlayerSlot } from '#lib/game/types.js';
    import { AI_STANCE_LABELS, DEFAULT_AI_DIFFICULTY, normalizeAiStance } from '#lib/game/constants/index.js';
    import { useWaitingRoom } from '#lib/composables/useWaitingRoom.js';

    const dispatch = createEventDispatcher() as (event: string, detail?: unknown) => void;

    interface Props {
        gameId: string;
        spectate?: boolean;
        ongameJoined: () => void;
        initialGame?: {
            status: string;
            players: PlayerRecord[];
            pendingConfiguration?: PendingGameConfiguration;
        } | null;
        ongameStarted?: (event: CustomEvent<{ gameId: string }>) => void;
        ongameLeft?: () => void;
    }

    let { gameId, initialGame = null, spectate = false, ongameJoined, ongameStarted, ongameLeft }: Props = $props();

    let game = $state<{
        status: string;
        players: PlayerRecord[];
        pendingConfiguration?: PendingGameConfiguration;
    } | null>(null);
    $effect(() => {
        game = initialGame;
    });

    let loading = $state(false);
    let error = $state<string | null>(null);
    let isConnected = $state(false);
    let currentPlayerId = $state<number | null>(null);
    let isCreator = $state(false);
    let showJoinDialog = $state(false);
    let joining = $state(false);
    let joinError = $state<string | null>(null);
    let rememberedName = $state('');

    const waitingRoom = useWaitingRoom({
        getGameId: () => gameId,
        getGame: () => game ?? initialGame,
        getSpectate: () => spectate,
        dispatch,
        getOngameStarted: () => ongameStarted,
        getOngameLeft: () => ongameLeft,
        setGame: g => (game = g),
        setLoading: v => (loading = v),
        setError: v => (error = v),
        setIsConnected: v => (isConnected = v),
        setCurrentPlayerId: v => (currentPlayerId = v),
        setIsCreator: v => (isCreator = v)
    });

    onMount(() => waitingRoom.mount());
    onDestroy(() => waitingRoom.destroy());

    const playerSlots = $derived((game?.pendingConfiguration?.playerSlots || []) as PlayerSlot[]);
    const players = $derived(game?.players ?? []);

    const getPlayerNameForSlot = (slotIndex: number): string | null => {
        const player = players.find(p => p.slotIndex === slotIndex);
        return player?.name ?? null;
    };

    const openSlots = $derived(
        playerSlots.filter(s => {
            if (s.type !== 'Open') return false;
            return !players.some(p => p.slotIndex === s.slotIndex);
        }).length
    );

    const filledSlots = $derived(
        playerSlots.filter(s => {
            if (s.type === 'Set' || s.type === 'AI') return true;
            if (s.type === 'Open') return players.some(p => p.slotIndex === s.slotIndex);
            return false;
        }).length
    );

    const seatedPlayerCount = $derived(filledSlots);
    const canStartGame = $derived(seatedPlayerCount >= 2);

    const discordInviteUrl = getDiscordInviteUrl();

    function configureCompany() {
        joinError = null;
        rememberedName = loadPlayerName() ?? '';
        showJoinDialog = true;
    }

    async function confirmJoin(setup: PlayerSetup) {
        if (!showJoinDialog || joining || spectate || currentPlayerId !== null) return;
        joining = true;
        joinError = null;
        try {
            const result = await joinGame(gameId, setup.companyName, setup);
            if (!result.playerId) throw new Error('Invalid join response');
            saveGameCreator(gameId, { ...result, playerName: setup.companyName, isCreator: false });
            showJoinDialog = false;
            ongameJoined();
        } catch (err) {
            joinError = err instanceof Error ? err.message : 'Failed to join game';
        } finally {
            joining = false;
        }
    }
</script>

{#if showJoinDialog}
    <JoinGameDialog
        isOpen
        playerName={rememberedName}
        submitting={joining}
        submitError={joinError ?? error}
        onsubmit={confirmJoin}
        onclose={() => (showJoinDialog = false)}
    />
{/if}

<div class="waiting-room-overlay" data-testid="waiting-room">
    <div class="waiting-room">
        <header>
            <h1>🌌 Waiting Room</h1>
            <div class="game-info">
                <span class="game-id">
                    Game: <strong>{gameId}</strong>
                    <CopyToClipboardButton
                        size="sm"
                        variant="default"
                        title="Copy invite link"
                        copiedTitle="Copied!"
                        ariaLabel="Copy invite link"
                        text={buildGameInviteUrl(gameId)}
                    />
                </span>
                <span class="connection-status" class:connected={isConnected}>
                    {isConnected ? '🟢 Connected' : '🔴 Disconnected'}
                </span>
            </div>
        </header>

        {#if error}
            <div class="error">{error}</div>
        {/if}

        <div class="content">
            {#if game}
                <section class="players-section">
                    <h2>Players ({seatedPlayerCount}/{playerSlots.length})</h2>
                    <div class="player-grid">
                        {#each playerSlots as slot (slot.slotIndex)}
                            {@const hasPlayer = !!getPlayerNameForSlot(slot.slotIndex)}
                            {@const playerName = getPlayerNameForSlot(slot.slotIndex)}
                            <div
                                class="player-slot"
                                class:filled={slot.type === 'Set' ||
                                    slot.type === 'AI' ||
                                    (slot.type === 'Open' && hasPlayer)}
                                class:open={slot.type === 'Open' && !hasPlayer}
                                class:current={slot.slotIndex === currentPlayerId}
                            >
                                <div class="slot-info">
                                    <span class="slot-name">
                                        <span class="slot-icon">
                                            {#if slot.type === 'Set'}
                                                👤
                                            {/if}
                                            {#if slot.type === 'AI'}
                                                🤖
                                            {/if}
                                            {#if slot.type === 'Open' && playerName}
                                                👤
                                            {/if}
                                            {#if slot.type === 'Open' && !playerName}
                                                🔓
                                            {/if}
                                        </span>
                                        {#if slot.type === 'Set'}
                                            {slot.name || playerName || `Player ${slot.slotIndex + 1}`}
                                        {/if}
                                        {#if slot.type === 'AI'}
                                            <span class="slot-ai-wrap">
                                                <span class="slot-ai-title"
                                                    >{slot.name || `AI ${slot.slotIndex + 1}`}</span
                                                >
                                                <span class="ai-slot-meta">
                                                    {slot.difficulty || DEFAULT_AI_DIFFICULTY} · {AI_STANCE_LABELS[
                                                        normalizeAiStance(slot.stance)
                                                    ]}
                                                </span>
                                            </span>
                                        {/if}
                                        {#if slot.type === 'Open'}
                                            {#if playerName}
                                                {playerName}
                                            {/if}
                                            {#if !playerName}
                                                <span class="open-text">&lt;Open&gt;</span>
                                            {/if}
                                        {/if}
                                    </span>
                                </div>

                                {#if slot.slotIndex === currentPlayerId}
                                    <span class="you-badge">YOU</span>
                                {/if}
                            </div>
                        {/each}
                    </div>
                </section>

                <div class="status-message">
                    {#if openSlots > 0}
                        <p>⏳ Waiting for {openSlots} more player{openSlots !== 1 ? 's' : ''}...</p>
                        <p class="share-hint">
                            Invite friends (game <strong>{gameId}</strong>):
                            <span class="share-id">
                                <InviteLinkButton {gameId} shareTitle="Join my Into the Singularity game" />
                            </span>
                        </p>
                    {/if}
                    {#if openSlots === 0}
                        <p class="ready">🚀 All players ready!</p>
                    {/if}
                    {#if discordInviteUrl}
                        <p class="discord-hint">
                            <a href={discordInviteUrl} target="_blank" rel="noopener noreferrer" class="discord-link">
                                Community Discord
                            </a>
                            <span class="discord-hint-rest"> — find players, schedule sessions, voice chat </span>
                        </p>
                    {/if}
                </div>
            {/if}
        </div>

        <footer>
            {#if !spectate && currentPlayerId === null && openSlots > 0}
                <Button variant="primary" onclick={configureCompany}>Configure company</Button>
            {/if}
            {#if isCreator && openSlots > 0}
                <button
                    class="start-btn"
                    data-testid="start-game-btn"
                    onclick={waitingRoom.handleStartGame}
                    disabled={loading || !canStartGame}
                >
                    {loading ? 'Starting...' : 'Start Anyway'}
                </button>
            {/if}
            <button class="leave-btn" onclick={waitingRoom.handleLeaveGame} disabled={joining}>
                {currentPlayerId === null ? 'Back to lobby' : 'Leave Game'}
            </button>
        </footer>
    </div>
</div>

<style>
    .waiting-room-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: linear-gradient(135deg, #0f0f1a 0%, #1a1a2e 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
        padding: 1rem;
    }

    .waiting-room {
        background: linear-gradient(145deg, #1e1e2e, #2a2a3e);
        border: 2px solid #4c1d95;
        border-radius: 16px;
        width: 100%;
        max-width: 700px;
        max-height: 90vh;
        overflow-y: auto;
        color: #e5e7eb;
    }

    header {
        padding: 1.5rem;
        border-bottom: 1px solid #374151;
        text-align: center;
    }

    h1 {
        margin: 0;
        font-size: 1.75rem;
        color: #a78bfa;
    }

    .game-info {
        display: flex;
        justify-content: center;
        gap: 1.5rem;
        margin-top: 0.5rem;
        font-size: 0.9rem;
        color: #9ca3af;
        flex-wrap: wrap;
    }

    .game-id {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
    }

    .game-id strong {
        color: #a78bfa;
        font-family: monospace;
    }

    .connection-status {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }

    .connection-status.connected {
        color: #22c55e;
    }

    .error {
        background: rgba(239, 68, 68, 0.1);
        border: 1px solid #ef4444;
        padding: 0.75rem;
        margin: 1rem;
        border-radius: 8px;
        color: #fca5a5;
        text-align: center;
    }

    .content {
        padding: 1.5rem;
    }

    .players-section {
        margin-bottom: 1.5rem;
    }

    h2 {
        margin: 0 0 1rem;
        font-size: 1rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    .player-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 0.75rem;
    }

    .player-slot {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        padding: 0.75rem;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid #374151;
        border-radius: 8px;
        transition: all 0.2s;
    }

    .player-slot.filled {
        border-color: #4c1d95;
    }

    .player-slot.current {
        border-color: #a855f7;
        background: rgba(168, 85, 247, 0.1);
    }

    .player-slot.open {
        border-style: dashed;
    }

    .slot-info {
        flex: 1;
        min-width: 0;
    }

    .slot-name {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-weight: 500;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .slot-ai-wrap {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 0.15rem;
        min-width: 0;
        white-space: normal;
    }

    .slot-ai-title {
        font-weight: 500;
    }

    .ai-slot-meta {
        font-size: 0.65rem;
        font-weight: 400;
        color: #9ca3af;
        line-height: 1.2;
    }

    .slot-icon {
        font-size: 1rem;
        flex-shrink: 0;
    }

    .open-text {
        color: #9ca3af;
    }

    .you-badge {
        position: absolute;
        top: -8px;
        right: 8px;
        background: #a855f7;
        color: white;
        padding: 0.125rem 0.5rem;
        border-radius: 4px;
        font-size: 0.7rem;
        font-weight: bold;
    }

    .status-message {
        text-align: center;
        padding: 1rem;
        background: rgba(168, 85, 247, 0.1);
        border-radius: 8px;
    }

    .status-message p {
        margin: 0.25rem 0;
    }

    .status-message .ready {
        color: #22c55e;
        font-weight: bold;
    }

    .share-hint {
        font-size: 0.9rem;
        color: #9ca3af;
    }

    .share-hint strong {
        color: #a78bfa;
        font-family: monospace;
    }

    .share-id {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        margin-left: 0.35rem;
    }

    .discord-hint {
        margin-top: 0.75rem;
        font-size: 0.9rem;
        color: #9ca3af;
        text-align: center;
    }

    .discord-link {
        color: #a78bfa;
        font-weight: 600;
        text-decoration: underline;
        text-underline-offset: 2px;
    }

    .discord-link:hover {
        color: #c4b5fd;
    }

    .discord-hint-rest {
        color: #9ca3af;
    }

    footer {
        display: flex;
        justify-content: center;
        gap: 1rem;
        padding: 1.5rem;
        border-top: 1px solid #374151;
    }

    .start-btn {
        padding: 0.75rem 2rem;
        background: linear-gradient(135deg, #22c55e, #16a34a);
        border: none;
        border-radius: 8px;
        color: white;
        font-weight: 600;
        cursor: pointer;
    }

    .start-btn:hover:not(:disabled) {
        background: linear-gradient(135deg, #16a34a, #15803d);
    }

    .start-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .leave-btn {
        padding: 0.75rem 2rem;
        background: #374151;
        border: none;
        border-radius: 8px;
        color: #e5e7eb;
        cursor: pointer;
    }

    .leave-btn:hover {
        background: #4b5563;
    }

    @media (max-width: 640px) {
        .player-grid {
            grid-template-columns: 1fr;
        }
    }
</style>

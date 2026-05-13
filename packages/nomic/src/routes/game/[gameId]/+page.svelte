<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import {
        LoadingState,
        Button,
        GameInfoHeader,
        PlayerSlotCard,
        WaitingRoomStatusMessage,
        ConfirmationModal
    } from 'shared-ui';
    import { WebSocketClient } from 'multiplayer-framework/client';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import type { GameRecord } from '$lib/game/types';
    import { describeRuleSentence } from '$lib/game/dsl/descriptors';
    import RuleBuilder from '$lib/components/RuleBuilder.svelte';
    import { MIN_PLAYERS_TO_START, VOTE_WINDOW_MS } from '$lib/game/constants';

    const storage = createClientStorage({ prefix: 'nomic_' });
    const POLL_MS = 2500;

    let phase = $state<'loading' | 'waiting' | 'playing' | 'error'>('loading');
    let game = $state<GameRecord | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let actionError = $state<string | null>(null);

    let wsClient: WebSocketClient<GameRecord> | null = null;
    let pollId: ReturnType<typeof setInterval> | null = null;
    let clock = $state(0);
    let clockId: ReturnType<typeof setInterval> | null = null;
    let showQuitConfirm = $state(false);

    const gameId = $derived($page.params.gameId as string);

    function getSlotInfo(slotIndex: number) {
        if (!game) return { type: 'disabled' as const, name: '', canJoin: false, color: '#71717a' };
        const p = game.players.find((x) => x.slotIndex === slotIndex);
        if (!p) {
            return { type: 'disabled' as const, name: '', canJoin: false, color: '#71717a' };
        }
        if (!p.name) {
            return {
                type: 'open' as const,
                name: 'Open seat',
                canJoin: false,
                color: '#34d399',
                isCurrentPlayer: false
            };
        }
        const cur = game.nomic.turn.turnOrder[game.nomic.turn.currentIndex];
        const isCur = p.id === cur;
        if (p.isAi) {
            return {
                type: 'ai' as const,
                name: p.name,
                canJoin: false,
                color: p.color,
                isCurrentPlayer: isCur
            };
        }
        return {
            type: slotIndex === game.hostSlotIndex ? ('creator' as const) : ('taken' as const),
            name: p.name,
            canJoin: false,
            color: p.color,
            isCurrentPlayer: isCur
        };
    }

    async function loadGame(opts?: { silent?: boolean }) {
        const silent = opts?.silent === true;
        if (!silent) {
            phase = 'loading';
            error = null;
        }
        try {
            const creator = storage.loadGameCreator(gameId);
            const api = new GameApiClient(gameId);
            const data = await api.getGameState();

            if (data.status === 'PENDING') {
                game = data;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'waiting';
                connectWebSocket();
                startPoll();
                return;
            }
            if (data.status === 'ACTIVE') {
                game = data;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'playing';
                connectWebSocket();
                startPoll();
                return;
            }
            if (!silent) {
                error = `Game ended or unavailable (${data.status})`;
                phase = 'error';
            }
        } catch (e) {
            if (!silent) {
                error = e instanceof Error ? e.message : 'Failed to load game';
                phase = 'error';
            }
        }
    }

    function connectWebSocket() {
        if (typeof window === 'undefined' || wsClient) return;
        wsClient = new WebSocketClient<GameRecord>(WEBSOCKET_CONFIG);
        wsClient.onConnectionChange((connected) => (wsConnected = connected));
        wsClient.onGameUpdate((state) => {
            if (state && typeof state === 'object' && 'gameId' in state) {
                game = state as GameRecord;
                const st = (state as GameRecord).status;
                if (st === 'ACTIVE') phase = 'playing';
                else if (st === 'PENDING') phase = 'waiting';
            }
        });
        wsClient.onGameStarted((payload) => {
            const gd = (payload as { gameData?: GameRecord })?.gameData;
            if (gd) game = gd;
            phase = 'playing';
        });
        wsClient.connect(gameId).catch(() => {});
    }

    function startPoll() {
        stopPoll();
        if (typeof window === 'undefined') return;
        pollId = setInterval(() => loadGame({ silent: true }), POLL_MS);
    }

    function stopPoll() {
        if (pollId !== null) {
            clearInterval(pollId);
            pollId = null;
        }
    }

    async function startGame() {
        if (mySlotIndex === null || !game) return;
        actionError = null;
        try {
            const api = new GameApiClient(gameId);
            const { game: g } = await api.startGame(mySlotIndex);
            game = g;
            phase = 'playing';
        } catch (e) {
            actionError = e instanceof Error ? e.message : 'Failed to start';
        }
    }

    async function submitProposal(title: string, kind: import('$lib/game/types').ProposalKind) {
        if (mySlotIndex === null) return;
        actionError = null;
        try {
            const api = new GameApiClient(gameId);
            const { game: g } = await api.submitProposal(mySlotIndex, title, kind);
            game = g;
        } catch (e) {
            actionError = e instanceof Error ? e.message : 'Failed to submit';
        }
    }

    async function vote(choice: import('$lib/game/types').VoteChoice) {
        if (mySlotIndex === null) return;
        actionError = null;
        try {
            const api = new GameApiClient(gameId);
            const { game: g } = await api.vote(mySlotIndex, choice);
            game = g;
        } catch (e) {
            actionError = e instanceof Error ? e.message : 'Failed to vote';
        }
    }

    const activeProposal = $derived(game?.nomic.activeProposal ?? null);
    const msLeft = $derived.by(() => {
        void clock;
        if (!activeProposal) return 0;
        return Math.max(0, activeProposal.deadlineAt - Date.now());
    });

    const currentTurnName = $derived.by(() => {
        const g = game;
        if (!g) return '—';
        const id = g.nomic.turn.turnOrder[g.nomic.turn.currentIndex];
        return g.players.find((p) => p.id === id)?.name ?? '—';
    });

    function formatMs(ms: number): string {
        const s = Math.ceil(ms / 1000);
        const m = Math.floor(s / 60);
        const r = s % 60;
        return m > 0 ? `${m}m ${r}s` : `${r}s`;
    }

    function leaveToHome() {
        showQuitConfirm = false;
        wsClient?.disconnect();
        wsClient = null;
        goto('/');
    }

    onMount(() => {
        loadGame();
        clockId = setInterval(() => {
            clock++;
        }, 1000);
    });

    onDestroy(() => {
        stopPoll();
        if (clockId !== null) clearInterval(clockId);
        wsClient?.disconnect();
        wsClient = null;
    });
</script>

<svelte:head>
    <title>Nomic game</title>
</svelte:head>

<div class="nomic-game">
{#if phase === 'loading'}
    <div class="page">
        <LoadingState loading={true} loadingText="Loading game..." />
    </div>
{:else if phase === 'error'}
    <div class="page">
        <p class="err">{error}</p>
        <Button variant="secondary" onclick={() => goto('/')}>Back</Button>
    </div>
{:else if phase === 'waiting' && game}
    <div class="page">
        <GameInfoHeader
            gameId={gameId}
            playerCount={game.players.filter((p) => p.name).length}
            maxPlayers={game.maxPlayers}
            isConnected={wsConnected}
        />
        <WaitingRoomStatusMessage
            openSlotsCount={game.maxPlayers - game.players.filter((p) => p.name).length}
            gameId={gameId}
            waitingText="Waiting for players…"
        />
        <div class="slots">
            {#each game.players as _, i (i)}
                <PlayerSlotCard slotIndex={i} slotInfo={getSlotInfo(i)} />
            {/each}
        </div>
        {#if mySlotIndex === game.hostSlotIndex && game.players.filter((p) => p.name).length >= MIN_PLAYERS_TO_START}
            <Button variant="primary" onclick={startGame}>Start game</Button>
        {/if}
        {#if actionError}<p class="err">{actionError}</p>{/if}
        <Button variant="ghost" onclick={() => goto('/')}>Leave</Button>
    </div>
{:else if phase === 'playing' && game}
    <div class="page wide">
        <header class="head">
            <div>
                <h1>Nomic</h1>
                <p class="sub">
                    Threshold: <strong>{game.nomic.votingThreshold}</strong>
                    ·                     Turn:
                    <strong>{currentTurnName}</strong>
                </p>
            </div>
            <GameInfoHeader
                gameId={gameId}
                playerCount={game.players.filter((p) => p.name).length}
                maxPlayers={game.maxPlayers}
                isConnected={wsConnected}
                headline="Game"
            />
        </header>

        <section class="scores">
            {#each game.players.filter((p) => p.name) as p (p.id)}
                <div class="scorecard" class:muted={p.cannotEarnUntil}>
                    <span class="nm">{p.name}</span>
                    <span class="pts">{p.score} pts</span>
                </div>
            {/each}
        </section>

        {#if activeProposal}
            <section class="vote-panel">
                <h2>Vote: {activeProposal.title}</h2>
                <p class="deadline">Time left: {formatMs(msLeft)} (window {VOTE_WINDOW_MS / 1000}s)</p>
                <div class="row">
                    <Button variant="primary" onclick={() => vote('FOR')}>For</Button>
                    <Button variant="secondary" onclick={() => vote('AGAINST')}>Against</Button>
                    <Button variant="ghost" onclick={() => vote('ABSTAIN')}>Abstain</Button>
                </div>
            </section>
        {:else}
            <p class="hint">No vote open — propose from the builder or wait for the queue.</p>
        {/if}

        <section class="rules">
            <h2>Standing rules</h2>
            <ul>
                {#each game.nomic.rules as r (r.id)}
                    <li>
                        <span class="badge" class:im={!r.mutable}>{r.mutable ? 'mutable' : 'immutable'}</span>
                        <strong>{r.title}</strong>
                        <div class="dsl">{describeRuleSentence(r.dsl.when, r.dsl.who, r.dsl.then)}</div>
                    </li>
                {/each}
            </ul>
        </section>

        {#if mySlotIndex !== null}
            <RuleBuilder rules={game.nomic.rules} onSubmit={submitProposal} />
        {/if}

        <section class="log">
            <h2>Activity</h2>
            <ol>
                {#each [...game.activity].reverse().slice(0, 40) as e, revIdx (game.activity.length - 1 - revIdx)}
                    <li>{new Date(e.at).toLocaleTimeString()} — {e.message}</li>
                {/each}
            </ol>
        </section>

        {#if actionError}<p class="err">{actionError}</p>{/if}
        <div class="quit-row">
            <Button variant="danger" size="sm" onclick={() => (showQuitConfirm = true)}>Quit</Button>
        </div>
        <ConfirmationModal
            isOpen={showQuitConfirm}
            title="Leave game?"
            message="You will return to the home page. The game continues for other players."
            confirmText="Quit"
            cancelText="Cancel"
            variant="danger"
            onconfirm={leaveToHome}
            oncancel={() => (showQuitConfirm = false)}
        />
    </div>
{:else}
    <div class="page">
        <LoadingState loading={true} loadingText="Loading..." />
    </div>
{/if}
</div>

<style>
    .nomic-game {
        min-height: 100vh;
        box-sizing: border-box;
        background: linear-gradient(
            165deg,
            rgba(5, 5, 10, 0.97) 0%,
            rgba(12, 10, 22, 0.96) 42%,
            rgba(7, 7, 14, 0.98) 100%
        );
        padding: 1rem;
    }

    .nomic-game .scorecard {
        background: rgba(28, 28, 32, 0.98);
        border-color: #52525b;
    }

    .nomic-game .rules li {
        background: rgba(16, 16, 22, 0.98);
        border-color: #52525b;
    }

    .nomic-game .vote-panel {
        background: rgba(14, 14, 18, 0.98);
    }

    .nomic-game :global(h1),
    .nomic-game :global(h2) {
        color: #f4f4f5;
        text-shadow: 0 1px 3px rgba(0, 0, 0, 0.65);
    }

    .page {
        min-height: 100%;
        padding: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
    }
    .page.wide {
        align-items: stretch;
        max-width: 52rem;
        margin: 0 auto;
    }
    .err {
        color: #f87171;
        margin: 0;
    }
    .slots {
        display: flex;
        gap: 1rem;
        flex-wrap: wrap;
        justify-content: center;
    }
    .head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 1rem;
        flex-wrap: wrap;
    }
    .head h1 {
        margin: 0;
        font-size: 1.5rem;
    }
    .sub {
        margin: 0.25rem 0 0;
        font-size: 0.85rem;
        color: #a1a1aa;
    }
    .scores {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
    }
    .scorecard {
        background: #27272a;
        border: 1px solid #3f3f46;
        border-radius: 0.5rem;
        padding: 0.5rem 0.75rem;
        display: flex;
        flex-direction: column;
        gap: 0.15rem;
    }
    .scorecard.muted {
        opacity: 0.65;
    }
    .nm {
        font-size: 0.8rem;
        color: #d4d4d8;
    }
    .pts {
        font-weight: 700;
        color: #e4e4e7;
    }
    .vote-panel {
        border: 1px solid #52525b;
        border-radius: 0.75rem;
        padding: 1rem;
        background: #18181b;
    }
    .vote-panel h2 {
        margin: 0 0 0.5rem;
        font-size: 1.1rem;
    }
    .deadline {
        margin: 0 0 0.75rem;
        font-size: 0.85rem;
        color: #fbbf24;
    }
    .row {
        display: flex;
        gap: 0.5rem;
        flex-wrap: wrap;
    }
    .hint {
        color: #a1a1aa;
        font-size: 0.9rem;
    }
    .rules h2,
    .log h2 {
        font-size: 1rem;
        margin: 0 0 0.5rem;
    }
    .rules ul {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .rules li {
        border: 1px solid #3f3f46;
        border-radius: 0.5rem;
        padding: 0.6rem 0.75rem;
        background: #0c0c0e;
    }
    .badge {
        font-size: 0.65rem;
        text-transform: uppercase;
        padding: 0.1rem 0.35rem;
        border-radius: 0.25rem;
        margin-right: 0.35rem;
        background: #3f3f46;
        color: #e4e4e7;
    }
    .badge.im {
        background: #7f1d1d;
        color: #fecaca;
    }
    .dsl {
        font-size: 0.8rem;
        color: #a78bfa;
        margin-top: 0.35rem;
    }
    .log ol {
        font-size: 0.8rem;
        color: #d4d4d8;
        max-height: 14rem;
        overflow: auto;
        padding-left: 1.2rem;
        margin: 0;
    }
    .quit-row {
        align-self: flex-end;
        margin-top: 0.25rem;
    }
</style>

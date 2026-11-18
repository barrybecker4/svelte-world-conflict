<script lang="ts">
    import { onDestroy, onMount, untrack } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import { solveResult } from '$lib/client/matchResult';
    import ResultDialog from '$lib/components/ResultDialog.svelte';
    import {
        LoadingState,
        Button,
        GameInfoHeader,
        PlayerSlotCard,
        WaitingRoomStatusMessage,
        useWaitingRoomSync
    } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import type { ColorIndex, GameRecord, CodeCrackerState } from '$lib/game/types';
    import GuesserNav from '$lib/components/GuesserNav.svelte';
    import GuessStack from '$lib/components/GuessStack.svelte';
    import GuessComposer from '$lib/components/GuessComposer.svelte';
    import MasterSecretBar from '$lib/components/MasterSecretBar.svelte';
    import MasterColumns from '$lib/components/MasterColumns.svelte';
    import { clearAiTimers, scheduleAiGuesses } from '$lib/client/aiActor';

    const storage = createClientStorage({ prefix: 'cc_' });

    let phase = $state<'loading' | 'waiting' | 'playing' | 'completed' | 'error'>('loading');
    let game = $state<GameRecord | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let focusedSlot = $state<number | null>(null);
    let lockNotice = $state<string | null>(null);
    let now = $state(Date.now());
    let busy = $state(false);
    /** Survives GuessComposer remounts when AI/WS game sync refreshes the tree. */
    let guessDraft = $state<(ColorIndex | null)[]>([]);

    const aiTimers = new Map<number, ReturnType<typeof setTimeout>>();
    let tickTimer: ReturnType<typeof setInterval> | null = null;
    let clockTimer: ReturnType<typeof setInterval> | null = null;
    let prevLocked = $state(false);
    let dismissedGameId = $state<string | null>(null);

    const gameId = $derived($page.params.gameId as string);

    const outcome = $derived(
        solveResult({
            status: game?.status ?? '',
            winnerSlotIndex: game?.codeCracker.winnerSlotIndex ?? null,
            noWinner: game?.codeCracker.noWinner ?? false,
            mySlotIndex,
            dismissed: dismissedGameId === gameId
        })
    );
    const winnerName = $derived.by(() => {
        const current = game;
        if (!current || current.codeCracker.winnerSlotIndex === null) return 'A guesser';
        return (
            current.players.find(p => p.slotIndex === current.codeCracker.winnerSlotIndex)?.name ||
            'A guesser'
        );
    });

    const me = $derived(game?.players.find(p => p.slotIndex === mySlotIndex) ?? null);
    const isMaster = $derived(me?.role === 'master');
    const myBoard = $derived(
        game && mySlotIndex !== null
            ? game.codeCracker.boards.find(b => b.slotIndex === mySlotIndex) ?? null
            : null
    );

    $effect(() => {
        const n = game?.codeCracker.options.positions ?? 0;
        if (n <= 0) return;
        const len = untrack(() => guessDraft.length);
        if (len !== n) {
            guessDraft = Array.from({ length: n }, () => null);
        }
    });

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        if (phase === 'waiting') return 'waiting';
        if (phase === 'playing') return 'playing';
        return 'none';
    }

    function applyGame(data: GameRecord) {
        const wasLocked = prevLocked;
        game = data;
        prevLocked = data.codeCracker.secretLocked;
        if (!wasLocked && data.codeCracker.secretLocked && data.status === 'ACTIVE') {
            lockNotice = 'Secret locked — guessing is open.';
            setTimeout(() => {
                if (lockNotice) lockNotice = null;
            }, 4000);
        }
        if (focusedSlot === null) {
            const pending = data.codeCracker.boards.find(b => b.status === 'waiting_score');
            focusedSlot = pending?.slotIndex ?? data.codeCracker.boards[0]?.slotIndex ?? null;
        }
        if (data.status === 'PENDING') phase = 'waiting';
        else if (data.status === 'ACTIVE') phase = 'playing';
        else if (data.status === 'COMPLETED') phase = 'completed';

        scheduleAiGuesses(data, gameId, mySlotIndex, aiTimers);
    }

    function handleWsGameUpdate(state: CodeCrackerState & { status?: string }) {
        if (!game || !state || typeof state !== 'object') return;
        if (!('boards' in state)) {
            void loadGame({ silent: true });
            return;
        }
        applyGame({
            ...game,
            status: (state.status as GameRecord['status']) ?? game.status,
            codeCracker: state
        });
        // Refetch redacted full record for safety
        void loadGame({ silent: true });
    }

    useWaitingRoomSync<CodeCrackerState & { status?: string }>({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (mySlotIndex !== null ? String(mySlotIndex) : undefined),
        enabled: () => phase === 'waiting' || phase === 'playing',
        pollMode: syncPollMode,
        fetchState: () => loadGame({ silent: true }),
        onGameUpdate: handleWsGameUpdate,
        onGameStarted: () => {
            void loadGame({ silent: true });
        },
        onConnectionChange: connected => {
            wsConnected = connected;
        }
    });

    async function loadGame(opts?: { silent?: boolean }) {
        const silent = opts?.silent === true;
        if (!silent) {
            phase = 'loading';
            error = null;
        }
        try {
            const creator = storage.loadGameCreator(gameId);
            mySlotIndex = creator?.playerSlotIndex ?? mySlotIndex;
            const api = new GameApiClient(gameId);
            const data = await api.getGameState(mySlotIndex);
            applyGame(data);
        } catch (e) {
            if (!silent) {
                error = e instanceof Error ? e.message : 'Failed to load game';
                phase = 'error';
            }
        }
    }

    async function handleStartAnyway() {
        if (mySlotIndex === null) return;
        busy = true;
        try {
            const api = new GameApiClient(gameId);
            const res = await api.start(mySlotIndex, { startAnyway: true });
            applyGame(res.game);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Start failed';
        } finally {
            busy = false;
        }
    }

    async function handleJoinOpenSeat() {
        const name =
            storage.loadGameCreator(gameId)?.playerName || storage.loadPlayerName()?.trim();
        if (!name) {
            error = 'Set your name from the home page first';
            return;
        }
        busy = true;
        try {
            const result = await GameApiClient.joinGame(gameId, name);
            storage.saveGameCreator(gameId, {
                playerId: String(result.player.slotIndex),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name
            });
            mySlotIndex = result.player.slotIndex;
            applyGame(result.game);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Join failed';
        } finally {
            busy = false;
        }
    }

    async function handleLock(pegs: ColorIndex[]) {
        if (mySlotIndex === null) return;
        busy = true;
        try {
            const api = new GameApiClient(gameId);
            const res = await api.lock(mySlotIndex, pegs);
            applyGame(res.game);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Lock failed';
        } finally {
            busy = false;
        }
    }

    async function handleGuess(pegs: ColorIndex[]) {
        if (mySlotIndex === null) return;
        busy = true;
        try {
            const api = new GameApiClient(gameId);
            const res = await api.guess(mySlotIndex, pegs);
            applyGame(res.game);
            const n = res.game.codeCracker.options.positions;
            guessDraft = Array.from({ length: n }, () => null);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Guess failed';
        } finally {
            busy = false;
        }
    }

    async function handleScore(guesserSlot: number) {
        if (mySlotIndex === null) return;
        busy = true;
        try {
            const api = new GameApiClient(gameId);
            const res = await api.score(mySlotIndex, guesserSlot);
            applyGame(res.game);
            focusedSlot = guesserSlot;
        } catch (e) {
            error = e instanceof Error ? e.message : 'Score failed';
        } finally {
            busy = false;
        }
    }

    async function handleRematch() {
        if (mySlotIndex === null) return;
        busy = true;
        try {
            const api = new GameApiClient(gameId);
            const res = await api.rematch(mySlotIndex);
            if (res.gameId) {
                storage.saveGameCreator(res.gameId, {
                    playerId: String(mySlotIndex),
                    playerSlotIndex: mySlotIndex,
                    playerName: me?.name ?? 'Player'
                });
                await goto(`/game/${res.gameId}`);
            }
        } catch (e) {
            error = e instanceof Error ? e.message : 'Rematch failed';
        } finally {
            busy = false;
        }
    }

    onMount(() => {
        void loadGame();
        clockTimer = setInterval(() => {
            now = Date.now();
        }, 250);
        tickTimer = setInterval(() => {
            if (phase !== 'playing' || !game) return;
            const due = game.codeCracker.boards.some(
                b => b.pending && b.pending.scoreDeadlineAt <= Date.now()
            );
            if (due) {
                const api = new GameApiClient(gameId);
                void api.tick(mySlotIndex).then(res => applyGame(res.game));
            }
        }, 1000);
    });

    onDestroy(() => {
        clearAiTimers(aiTimers);
        if (tickTimer) clearInterval(tickTimer);
        if (clockTimer) clearInterval(clockTimer);
    });

    function getSlotInfo(slotIndex: number) {
        if (!game) {
            return {
                type: 'disabled' as const,
                name: '',
                color: '#6b7280',
                isCurrentPlayer: false
            };
        }
        const p = game.players.find(x => x.slotIndex === slotIndex);
        if (!p?.name) {
            return {
                type: 'open' as const,
                name: '',
                color: '#10b981',
                isCurrentPlayer: false
            };
        }
        if (p.isAI) {
            return {
                type: 'ai' as const,
                name: p.name,
                color: p.color,
                isCurrentPlayer: false
            };
        }
        return {
            type: slotIndex === game.hostSlotIndex ? ('creator' as const) : ('taken' as const),
            name: p.name,
            color: p.color,
            isCurrentPlayer: mySlotIndex === slotIndex
        };
    }
</script>

{#if phase === 'loading'}
    <div class="wrap">
        <LoadingState loading={true} loadingText="Loading Code Cracker…" />
    </div>
{:else if phase === 'error'}
    <div class="wrap">
        <p class="err">{error}</p>
        <Button onclick={() => goto('/')}>Home</Button>
    </div>
{:else if phase === 'waiting' && game}
    {@const filledCount = game.players.filter(p => p.name).length}
    {@const maxPlayers = game.players.length}
    <div class="wrap waiting" data-testid="waiting-room">
        <GameInfoHeader
            {gameId}
            playerCount={filledCount}
            {maxPlayers}
            isConnected={wsConnected}
            headline="Code Cracker waiting room"
        />
        <WaitingRoomStatusMessage
            openSlotsCount={maxPlayers - filledCount}
            {gameId}
            waitingText="Waiting for players to join — or start anyway with AI."
        />
        <div class="slots">
            {#each game.players as p (p.slotIndex)}
                <PlayerSlotCard
                    slotIndex={p.slotIndex}
                    slotInfo={getSlotInfo(p.slotIndex)}
                    slotLabel={i =>
                        game!.players.find(x => x.slotIndex === i)?.role === 'master'
                            ? 'Master'
                            : `Guesser ${i}`}
                />
            {/each}
        </div>
        {#if mySlotIndex === null && game.players.some(p => !p.name)}
            <Button variant="primary" disabled={busy} onclick={handleJoinOpenSeat} data-testid="join-seat">
                Join open seat
            </Button>
        {/if}
        {#if mySlotIndex === game.hostSlotIndex && maxPlayers - filledCount > 0}
            <Button
                variant="primary"
                disabled={busy}
                onclick={handleStartAnyway}
                data-testid="start-game"
            >
                Start anyway
            </Button>
        {/if}
        {#if error}<p class="err">{error}</p>{/if}
    </div>
{:else if (phase === 'playing' || phase === 'completed') && game}
    <div class="play" data-testid="game-play">
        <GameInfoHeader
            {gameId}
            playerCount={game.players.filter(p => p.name).length}
            maxPlayers={game.players.length}
            isConnected={wsConnected}
            headline={phase === 'completed'
                ? game!.codeCracker.noWinner
                    ? 'No winner'
                    : `Winner: ${game!.players.find(p => p.slotIndex === game!.codeCracker.winnerSlotIndex)?.name ?? ''}`
                : isMaster
                  ? 'Master view'
                  : 'Guesser view'}
        />

        {#if lockNotice}
            <div class="notice" data-testid="lock-notice">{lockNotice}</div>
        {/if}

        <MasterSecretBar
            options={game.codeCracker.options}
            secret={game.codeCracker.secret}
            locked={game.codeCracker.secretLocked}
            canEdit={!!isMaster}
            {busy}
            onLock={handleLock}
        />

        <div class="body">
            <GuesserNav
                {game}
                focusedSlot={focusedSlot}
                clickable={!!isMaster}
                onFocus={slot => (focusedSlot = slot)}
            />

            {#if isMaster}
                <MasterColumns
                    {game}
                    focusedSlot={focusedSlot ?? game.codeCracker.boards[0]?.slotIndex ?? 0}
                    onFocus={slot => (focusedSlot = slot)}
                    onAutoScore={handleScore}
                    {now}
                />
            {:else}
                <div class="guesser-main">
                    {#if myBoard}
                        <GuessStack board={myBoard} scoringMode={game.codeCracker.options.scoringMode} />
                        {#if phase === 'playing' && myBoard.status === 'active'}
                            <GuessComposer
                                positions={game.codeCracker.options.positions}
                                numColors={game.codeCracker.options.numColors}
                                pegs={guessDraft}
                                disabled={!game.codeCracker.secretLocked}
                                {busy}
                                onPegsChange={v => (guessDraft = v)}
                                onSubmit={handleGuess}
                            />
                        {:else if !game.codeCracker.secretLocked}
                            <p class="hint">Waiting for Master to lock the secret…</p>
                        {:else if myBoard.status === 'waiting_score'}
                            <p class="hint">Waiting for score…</p>
                        {:else if myBoard.status === 'eliminated'}
                            <p class="hint">Eliminated — out of guesses.</p>
                        {:else if myBoard.status === 'solved'}
                            <p class="hint">You cracked the secret.</p>
                        {:else if phase === 'completed' && game.codeCracker.winnerSlotIndex !== null}
                            <p class="hint" data-testid="result-hint">
                                {winnerName} cracked the secret.
                            </p>
                        {/if}
                    {:else}
                        <p class="hint">Spectating…</p>
                    {/if}
                </div>
            {/if}
        </div>

        {#if phase === 'completed' && !outcome.show}
            <div class="footer">
                <Button variant="primary" onclick={handleRematch} disabled={busy} data-testid="rematch">
                    Rematch
                </Button>
                <Button variant="ghost" onclick={() => goto('/')}>Home</Button>
            </div>
        {/if}
        {#if outcome.show}
            <ResultDialog
                localWon={outcome.localWon}
                {winnerName}
                {busy}
                onRematch={handleRematch}
                onHome={() => goto('/')}
                onClose={() => (dismissedGameId = gameId)}
            />
        {/if}
        {#if error}<p class="err">{error}</p>{/if}
    </div>
{/if}

<style>
    .wrap,
    .play {
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        padding: 0.75rem;
    }
    .slots {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
        gap: 0.75rem;
    }
    .body {
        display: flex;
        flex: 1;
        min-height: 0;
        border: 1px solid rgb(148 163 184 / 0.2);
        border-radius: 0.5rem;
        overflow: hidden;
    }
    .guesser-main {
        flex: 1;
        display: flex;
        flex-direction: column;
        min-width: 0;
    }
    .notice {
        background: rgb(34 197 94 / 0.15);
        border: 1px solid rgb(34 197 94 / 0.4);
        padding: 0.5rem 0.75rem;
        border-radius: 0.4rem;
        color: #86efac;
    }
    .hint {
        padding: 0.75rem;
        color: #94a3b8;
    }
    .err {
        color: #f87171;
    }
    .footer {
        display: flex;
        gap: 0.75rem;
    }
</style>

<script lang="ts">
    import { onDestroy, onMount, untrack } from 'svelte';
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import { solveResult } from '#lib/client/matchResult.js';
    import { rematchDestinationId } from '#lib/client/rematchEntry.js';
    import ResultDialog from '#lib/components/result/ResultDialog.svelte';
    import {
        LoadingState,
        Button,
        CollapsibleSidePanel,
        GameInstructionsModal,
        ConfirmationModal,
        useWaitingRoomSync
    } from 'shared-ui';
    import { TUTORIAL_CARDS } from '#lib/content/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import WaitingRoom from '#lib/components/waitingRoom/WaitingRoom.svelte';
    import { creatorRecordWithHostFlag } from '#lib/waitingRoom/pendingView.js';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/client/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import type { ColorIndex, GameRecord, CodeCrackerState } from '#lib/game/types.js';
    import GuesserNav from '#lib/components/play-nav/GuesserNav.svelte';
    import GuessStack from '#lib/components/guess-board/GuessStack.svelte';
    import GuessComposer from '#lib/components/guess-board/GuessComposer.svelte';
    import MasterSecretBar from '#lib/components/master/MasterSecretBar.svelte';
    import MasterColumns from '#lib/components/master/MasterColumns.svelte';
    import { clearAiTimers, scheduleAiGuesses } from '#lib/client/aiActor.js';
    import { shouldCelebrateCrack } from '#lib/client/crackedRow.js';
    import { shouldForceRevealSecret } from '#lib/client/secretReveal.js';
    import { nextFocusedSlot } from '#lib/client/winnerPresentation.js';
    import { secondsLeft } from '#lib/client/countdown.js';
    import { isStaleUpdate } from '#lib/client/staleUpdate.js';

    const storage = createClientStorage({ prefix: 'cc_' });
    const CELEBRATE_MS = 2100;

    let phase = $state<'loading' | 'waiting' | 'playing' | 'completed' | 'error'>('loading');
    let game = $state<GameRecord | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let focusedSlot = $state<number | null>(null);
    let lockNotice = $state<string | null>(null);
    let now = $state(Date.now());
    let busy = $state(false);
    let celebrateCrack = $state(false);
    let celebrateTimer: ReturnType<typeof setTimeout> | null = null;
    /** Survives GuessComposer remounts when AI/WS game sync refreshes the tree. */
    let guessDraft = $state<(ColorIndex | null)[]>([]);

    const aiTimers = new Map<number, ReturnType<typeof setTimeout>>();
    let tickTimer: ReturnType<typeof setInterval> | null = null;
    let clockTimer: ReturnType<typeof setInterval> | null = null;
    let prevLocked = $state(false);
    let dismissedGameId = $state<string | null>(null);
    let showInstructions = $state(false);
    let showResignConfirm = $state(false);
    let sidePanelOpen = $state(false);

    const gameId = $derived(page.params.gameId as string);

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
        return current.players.find(p => p.slotIndex === current.codeCracker.winnerSlotIndex)?.name || 'A guesser';
    });

    const me = $derived(game?.players.find(p => p.slotIndex === mySlotIndex) ?? null);
    const canResign = $derived.by(() => {
        if (phase !== 'playing' || !game || mySlotIndex === null || !me || me.isAI) return false;
        if (me.role === 'master') return true;
        const board = game.codeCracker.boards.find(b => b.slotIndex === mySlotIndex);
        return board?.status === 'active' || board?.status === 'waiting_score';
    });
    const isMaster = $derived(me?.role === 'master');
    const myBoard = $derived(
        game && mySlotIndex !== null ? (game.codeCracker.boards.find(b => b.slotIndex === mySlotIndex) ?? null) : null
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
        if (isStaleUpdate(game, data)) return;
        const wasLocked = prevLocked;
        const previousStatus = game?.status ?? null;
        game = data;
        prevLocked = data.codeCracker.secretLocked;
        if (!wasLocked && data.codeCracker.secretLocked && data.status === 'ACTIVE') {
            lockNotice = 'Secret locked — guessing is open.';
            setTimeout(() => {
                if (lockNotice) lockNotice = null;
            }, 4000);
        }
        focusedSlot = nextFocusedSlot({
            previousStatus,
            status: data.status,
            winnerSlotIndex: data.codeCracker.winnerSlotIndex,
            noWinner: data.codeCracker.noWinner,
            focusedSlot,
            boards: data.codeCracker.boards
        });
        if (
            shouldCelebrateCrack({
                previousStatus,
                status: data.status,
                noWinner: data.codeCracker.noWinner,
                winnerSlotIndex: data.codeCracker.winnerSlotIndex
            })
        ) {
            celebrateCrack = true;
            if (celebrateTimer) clearTimeout(celebrateTimer);
            celebrateTimer = setTimeout(() => {
                celebrateCrack = false;
                celebrateTimer = null;
            }, CELEBRATE_MS);
        }
        if (data.status === 'PENDING') {
            rememberHost(data.hostSlotIndex, data.gameId);
            phase = 'waiting';
        } else if (data.status === 'ACTIVE') phase = 'playing';
        else if (data.status === 'COMPLETED') phase = 'completed';

        scheduleAiGuesses(data, data.gameId, mySlotIndex, aiTimers);
    }

    /** The broadcast carries boards stripped for every viewer, so fetch this seat's view instead. */
    function handleWsGameUpdate() {
        if (!game) return;
        void loadGame({ silent: true });
    }

    useWaitingRoomSync<CodeCrackerState & { status?: string }>({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (mySlotIndex !== null ? String(mySlotIndex) : undefined),
        enabled: () => phase === 'playing',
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

    async function loadGame(opts?: { silent?: boolean; id?: string }) {
        const silent = opts?.silent === true;
        const id = opts?.id ?? gameId;
        if (!silent) {
            phase = 'loading';
            error = null;
        }
        try {
            const creator = storage.loadGameCreator(id);
            mySlotIndex = creator?.playerSlotIndex ?? mySlotIndex;
            const api = new GameApiClient(id);
            const data = await api.getGameState(mySlotIndex);
            applyGame(data);
        } catch (e) {
            if (!silent) {
                error = e instanceof Error ? e.message : 'Failed to load game';
                phase = 'error';
            }
        }
    }

    function rememberHost(hostSlotIndex: number, id = gameId) {
        const current = storage.loadGameCreator(id);
        const flagged = creatorRecordWithHostFlag(current, hostSlotIndex);
        if (!flagged || flagged === current || flagged.isCreator !== true) return;
        storage.saveGameCreator(id, flagged);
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

    async function handleConfirmResign() {
        if (mySlotIndex === null) {
            showResignConfirm = false;
            return;
        }
        busy = true;
        error = null;
        try {
            const api = new GameApiClient(gameId);
            const res = await api.resign(mySlotIndex);
            applyGame(res.game);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Resign failed';
        } finally {
            busy = false;
            showResignConfirm = false;
        }
    }

    async function handleRematch() {
        if (mySlotIndex === null) return;
        busy = true;
        error = null;
        try {
            const api = new GameApiClient(gameId);
            const res = await api.rematch(mySlotIndex);
            const nextId = rematchDestinationId(res);
            if (!nextId) {
                error = 'Rematch failed';
                return;
            }
            storage.saveGameCreator(nextId, {
                playerId: String(mySlotIndex),
                playerSlotIndex: mySlotIndex,
                playerName: me?.name ?? 'Player',
                ...(game && mySlotIndex === game.hostSlotIndex ? { isCreator: true } : {})
            });
            dismissedGameId = null;
            prevLocked = false;
            focusedSlot = null;
            lockNotice = null;
            guessDraft = [];
            await goto(`/game/${nextId}`);
            await loadGame({ id: nextId });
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
            const due = game.codeCracker.boards.some(b => b.pending && b.pending.scoreDeadlineAt <= Date.now());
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
        if (celebrateTimer) clearTimeout(celebrateTimer);
    });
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
    <WaitingRoom
        {gameId}
        initialGame={game}
        onGameStarted={() => loadGame({ silent: true })}
        onGameLeft={() => goto('/')}
    />
{:else if (phase === 'playing' || phase === 'completed') && game}
    {@const g = game}
    <div class="game-interface" data-testid="game-play">
        <CollapsibleSidePanel bind:open={sidePanelOpen} panelWidth="13.25rem" mainClass="cc-game-main">
            {#snippet panel()}
                <GuesserNav
                    game={g}
                    headline={isMaster ? 'Master' : 'Guesser'}
                    playerCount={g.players.filter(p => p.name).length}
                    maxPlayers={g.players.length}
                    isConnected={wsConnected}
                    showSecretStatus={!isMaster}
                    secretLocked={g.codeCracker.secretLocked}
                    secret={g.codeCracker.secret}
                    {focusedSlot}
                    clickable={!!isMaster}
                    playerName={me?.name ?? ''}
                    onFocus={slot => (focusedSlot = slot)}
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructions = true;
                    }}
                    onResign={canResign
                        ? () => {
                              sidePanelOpen = false;
                              showResignConfirm = true;
                          }
                        : undefined}
                />
            {/snippet}
            {#snippet main()}
                <div class="main-column">
                    {#if lockNotice}
                        <div class="notice" data-testid="lock-notice">{lockNotice}</div>
                    {/if}

                    {#if isMaster}
                        <MasterSecretBar
                            options={g.codeCracker.options}
                            secret={g.codeCracker.secret}
                            locked={g.codeCracker.secretLocked}
                            canEdit={true}
                            {busy}
                            forceReveal={shouldForceRevealSecret({ status: g.status })}
                            onLock={handleLock}
                        />
                        {#if !g.codeCracker.secretLocked}
                            <div class="setup-notice" data-testid="setup-notice" role="status">
                                Set each color, then Lock secret so Guessers can begin.
                            </div>
                        {/if}
                        <MasterColumns
                            game={g}
                            focusedSlot={focusedSlot ?? g.codeCracker.boards[0]?.slotIndex ?? 0}
                            onFocus={slot => (focusedSlot = slot)}
                            onAutoScore={handleScore}
                            {now}
                            {celebrateCrack}
                        />
                    {:else}
                        <div class="guesser-main">
                            {#if myBoard}
                                {#if phase === 'playing' && (myBoard.status === 'active' || myBoard.status === 'waiting_score')}
                                    <!-- Stays mounted while waiting so the layout and picker do not jump when the score lands. -->
                                    <GuessComposer
                                        positions={g.codeCracker.options.positions}
                                        numColors={g.codeCracker.options.numColors}
                                        pegs={guessDraft}
                                        disabled={!g.codeCracker.secretLocked}
                                        {busy}
                                        waitingSeconds={myBoard.pending
                                            ? secondsLeft(myBoard.pending.scoreDeadlineAt, now)
                                            : null}
                                        onPegsChange={v => (guessDraft = v)}
                                        onSubmit={handleGuess}
                                    />
                                {:else if !g.codeCracker.secretLocked}
                                    <p class="hint">Waiting for Master to lock the secret…</p>
                                {:else if myBoard.status === 'eliminated'}
                                    <p class="hint">Eliminated.</p>
                                {:else if myBoard.status === 'solved'}
                                    <p class="hint">You cracked the secret.</p>
                                {:else if phase === 'completed' && g.codeCracker.winnerSlotIndex !== null}
                                    <p class="hint" data-testid="result-hint">
                                        {winnerName} cracked the secret.
                                    </p>
                                {/if}
                                <GuessStack
                                    board={myBoard}
                                    scoringMode={g.codeCracker.options.scoringMode}
                                    positions={g.codeCracker.options.positions}
                                    maxGuesses={g.codeCracker.options.maxGuesses}
                                    {celebrateCrack}
                                />
                            {:else}
                                <p class="hint">Spectating…</p>
                            {/if}
                        </div>
                    {/if}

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
                            isMaster={!!isMaster}
                            {winnerName}
                            secret={g.codeCracker.secret}
                            {busy}
                            onRematch={handleRematch}
                            onHome={() => goto('/')}
                            onClose={() => (dismissedGameId = gameId)}
                        />
                    {/if}
                    {#if error}<p class="err">{error}</p>{/if}
                </div>
            {/snippet}
        </CollapsibleSidePanel>
    </div>

    {#if showInstructions}
        <GameInstructionsModal
            tutorialCards={TUTORIAL_CARDS}
            gameTitle="Code Cracker"
            subtitle="One Master. Many Guessers."
            userName={me?.name}
            version={VERSION}
            oncomplete={() => (showInstructions = false)}
            onclose={() => (showInstructions = false)}
        />
    {/if}

    <ConfirmationModal
        isOpen={showResignConfirm}
        title="Resign?"
        message={isMaster
            ? 'Are you sure you want to resign? The match will end with no winner.'
            : 'Are you sure you want to resign? You will be eliminated from this match.'}
        confirmText="Resign"
        cancelText="Cancel"
        variant="danger"
        onconfirm={handleConfirmResign}
        oncancel={() => (showResignConfirm = false)}
    />
{/if}

<style>
    .wrap {
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        padding: 0.75rem;
    }
    .game-interface {
        width: 100%;
        height: 100dvh;
        overflow: hidden;
        background: #09090b;
    }
    .game-interface :global(.cc-game-main) {
        display: flex;
        flex-direction: column;
        min-height: 0;
        min-width: 0;
        height: 100%;
        overflow: hidden;
        background: rgb(15 23 42 / 0.35);
    }
    .main-column {
        flex: 1;
        display: flex;
        flex-direction: column;
        min-height: 0;
        min-width: 0;
        overflow: hidden;
    }
    .guesser-main {
        flex: 1;
        display: flex;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
        overflow: auto;
    }
    .notice {
        background: rgb(34 197 94 / 0.15);
        border: 1px solid rgb(34 197 94 / 0.4);
        padding: 0.5rem 0.75rem;
        border-radius: 0.4rem;
        color: #86efac;
        margin: 0.5rem 0.75rem 0;
        flex-shrink: 0;
    }
    .setup-notice {
        background: rgb(251 191 36 / 0.12);
        border: 1px solid rgb(251 191 36 / 0.45);
        padding: 0.5rem 0.75rem;
        border-radius: 0.4rem;
        color: #fbbf24;
        margin: 0.5rem 0.75rem 0;
        flex-shrink: 0;
        font-weight: 600;
        font-size: 0.9rem;
    }
    .hint {
        padding: 0.75rem;
        color: #94a3b8;
    }
    .err {
        color: #f87171;
        padding: 0.5rem 0.75rem;
    }
    .footer {
        display: flex;
        gap: 0.75rem;
        padding: 0.75rem;
        flex-shrink: 0;
    }
</style>

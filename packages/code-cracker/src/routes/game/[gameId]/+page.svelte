<script lang="ts">
    import { onDestroy, onMount, untrack } from 'svelte';
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import { solveResult } from '#lib/client/matchResult.js';
    import { rematchDestinationId } from '#lib/client/rematchEntry.js';
    import { playPath, LoadingState, Button, useWaitingRoomSync } from 'shared-ui';
    import WaitingRoom from '#lib/components/waitingRoom/WaitingRoom.svelte';
    import GamePlayView from '#lib/components/play/GamePlayView.svelte';
    import { creatorRecordWithHostFlag } from '#lib/waitingRoom/pendingView.js';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/client/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import type { ColorIndex, GameRecord, CodeCrackerState } from '#lib/game/types.js';
    import { clearAiTimers, scheduleAiGuesses } from '#lib/client/aiActor.js';
    import { planGameUpdate } from '#lib/play/applyGameUpdate.js';
    import {
        resignButtonState,
        emptyPegDraft,
        hasOverdueScoreDeadline,
        rematchCreatorSnapshot,
        winnerDisplayName,
        type PlayPhase
    } from '#lib/play/playHelpers.js';

    const storage = createClientStorage({ prefix: 'cc_' });
    const CELEBRATE_MS = 2100;
    const LOCK_NOTICE_MS = 4000;
    const WS_CONNECT_GRACE_MS = 15000;

    let phase = $state<PlayPhase>('loading');
    let game = $state<GameRecord | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let wsEverConnected = $state(false);
    let wsConnectGraceOver = $state(false);
    let focusedSlot = $state<number | null>(null);
    let lockNotice = $state<string | null>(null);
    let now = $state(Date.now());
    let busy = $state(false);
    let celebrateCrack = $state(false);
    let celebrateTimer: ReturnType<typeof setTimeout> | null = null;
    let lockNoticeTimer: ReturnType<typeof setTimeout> | null = null;
    /** Survives GuessComposer remounts when AI/WS game sync refreshes the tree. */
    let guessDraft = $state<(ColorIndex | null)[]>([]);

    const aiTimers = new Map<number, ReturnType<typeof setTimeout>>();
    let tickTimer: ReturnType<typeof setInterval> | null = null;
    let clockTimer: ReturnType<typeof setInterval> | null = null;
    let prevLocked = $state(false);
    let dismissedGameId = $state<string | null>(null);
    let showInstructions = $state(false);
    let showResignConfirm = $state(false);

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
    const winnerName = $derived(game ? winnerDisplayName(game) : 'A guesser');
    const me = $derived(game?.players.find(p => p.slotIndex === mySlotIndex) ?? null);
    const resign = $derived(resignButtonState({ phase, game, mySlotIndex, me }));
    const isMaster = $derived(me?.role === 'master');
    const wsConnecting = $derived(!wsConnected && !wsEverConnected && !wsConnectGraceOver);
    const myBoard = $derived(
        game && mySlotIndex !== null ? (game.codeCracker.boards.find(b => b.slotIndex === mySlotIndex) ?? null) : null
    );

    $effect(() => {
        const n = game?.codeCracker.options.positions ?? 0;
        if (n <= 0) return;
        const len = untrack(() => guessDraft.length);
        if (len !== n) guessDraft = emptyPegDraft(n);
    });

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        if (phase === 'waiting') return 'waiting';
        if (phase === 'playing') return 'playing';
        return 'none';
    }

    function clearLockNoticeTimer() {
        if (lockNoticeTimer) clearTimeout(lockNoticeTimer);
        lockNoticeTimer = null;
    }

    function showLockNotice() {
        lockNotice = 'Secret locked — guessing is open.';
        clearLockNoticeTimer();
        lockNoticeTimer = setTimeout(() => {
            lockNotice = null;
            lockNoticeTimer = null;
        }, LOCK_NOTICE_MS);
    }

    function pulseCelebrate() {
        celebrateCrack = true;
        if (celebrateTimer) clearTimeout(celebrateTimer);
        celebrateTimer = setTimeout(() => {
            celebrateCrack = false;
            celebrateTimer = null;
        }, CELEBRATE_MS);
    }

    function applyGame(data: GameRecord) {
        const planned = planGameUpdate({
            current: game,
            next: data,
            prevLocked,
            focusedSlot
        });
        if (planned.skipped) return;
        game = planned.game;
        prevLocked = planned.prevLocked;
        focusedSlot = planned.focusedSlot;
        phase = planned.phase;
        if (planned.showLockNotice) showLockNotice();
        if (planned.celebrate) pulseCelebrate();
        if (planned.rememberHostSlot !== null) {
            rememberHost(planned.rememberHostSlot, planned.game.gameId);
        }
        scheduleAiGuesses(planned.game, planned.game.gameId, mySlotIndex, aiTimers);
    }

    function handleWsGameUpdate() {
        if (!game) return;
        void loadGame({ silent: true });
    }

    useWaitingRoomSync<CodeCrackerState & { status?: string }>({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (mySlotIndex !== null ? String(mySlotIndex) : undefined),
        // Stay subscribed after the match so a rematch started by someone else shows up (WS only, no polling).
        enabled: () => phase === 'playing' || phase === 'completed',
        pollMode: syncPollMode,
        fetchState: () => loadGame({ silent: true }),
        onGameUpdate: handleWsGameUpdate,
        onGameStarted: () => {
            void loadGame({ silent: true });
        },
        onConnectionChange: connected => {
            wsConnected = connected;
            if (connected) wsEverConnected = true;
        }
    });

    // Live sync only connects once play starts; show "Connecting" (not "Offline") until it does.
    $effect(() => {
        void gameId;
        if (phase !== 'playing') return;
        wsEverConnected = untrack(() => wsConnected);
        wsConnectGraceOver = false;
        const id = setTimeout(() => (wsConnectGraceOver = true), WS_CONNECT_GRACE_MS);
        return () => clearTimeout(id);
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
            applyGame(await new GameApiClient(id).getGameState(mySlotIndex));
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

    async function runSeatAction(
        label: string,
        action: (api: GameApiClient, slot: number) => Promise<{ game: GameRecord }>,
        after?: (res: { game: GameRecord }) => void
    ) {
        if (mySlotIndex === null) return;
        busy = true;
        try {
            const res = await action(new GameApiClient(gameId), mySlotIndex);
            applyGame(res.game);
            after?.(res);
        } catch (e) {
            error = e instanceof Error ? e.message : label;
        } finally {
            busy = false;
        }
    }

    async function handleLock(pegs: ColorIndex[]) {
        await runSeatAction('Lock failed', (api, slot) => api.lock(slot, pegs));
    }

    async function handleGuess(pegs: ColorIndex[]) {
        await runSeatAction(
            'Guess failed',
            (api, slot) => api.guess(slot, pegs),
            res => {
                // The picker stays live while submitting; keep a draft the player already started changing.
                if (guessDraft.every((p, i) => p === pegs[i])) {
                    guessDraft = emptyPegDraft(res.game.codeCracker.options.positions);
                }
            }
        );
    }

    async function handleScore(guesserSlot: number) {
        await runSeatAction(
            'Score failed',
            (api, slot) => api.score(slot, guesserSlot),
            () => {
                focusedSlot = guesserSlot;
            }
        );
    }

    async function handleConfirmResign() {
        if (mySlotIndex === null) {
            showResignConfirm = false;
            return;
        }
        error = null;
        await runSeatAction('Resign failed', (api, slot) => api.resign(slot));
        showResignConfirm = false;
    }

    function resetLocalMatchUi() {
        dismissedGameId = null;
        prevLocked = false;
        focusedSlot = null;
        lockNotice = null;
        clearLockNoticeTimer();
        guessDraft = [];
    }

    async function handleRematch() {
        if (mySlotIndex === null) return;
        busy = true;
        error = null;
        try {
            const res = await new GameApiClient(gameId).rematch(mySlotIndex);
            const nextId = rematchDestinationId(res);
            if (!nextId) {
                error = 'Rematch failed';
                return;
            }
            storage.saveGameCreator(
                nextId,
                rematchCreatorSnapshot({
                    game: game!,
                    mySlotIndex,
                    myName: me?.name ?? 'Player'
                })
            );
            resetLocalMatchUi();
            await goto(playPath(nextId));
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
            if (!hasOverdueScoreDeadline(game.codeCracker.boards, Date.now())) return;
            void new GameApiClient(gameId)
                .tick(mySlotIndex)
                .then(res => applyGame(res.game))
                .catch(e => {
                    error = e instanceof Error ? e.message : 'Tick failed';
                });
        }, 1000);
    });

    onDestroy(() => {
        clearAiTimers(aiTimers);
        if (tickTimer) clearInterval(tickTimer);
        if (clockTimer) clearInterval(clockTimer);
        if (celebrateTimer) clearTimeout(celebrateTimer);
        clearLockNoticeTimer();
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
        onGameLeft={() => goto('/?view=lobby')}
    />
{:else if (phase === 'playing' || phase === 'completed') && game}
    <GamePlayView
        {game}
        {phase}
        isMaster={!!isMaster}
        meName={me?.name ?? ''}
        {myBoard}
        bind:focusedSlot
        bind:guessDraft
        {lockNotice}
        {wsConnected}
        {wsConnecting}
        {busy}
        {now}
        {celebrateCrack}
        {winnerName}
        outcomeShow={outcome.show}
        outcomeLocalWon={outcome.localWon}
        {error}
        {resign}
        bind:showInstructions
        bind:showResignConfirm
        onLock={handleLock}
        onGuess={handleGuess}
        onScore={handleScore}
        onRematch={handleRematch}
        onHome={() => goto('/')}
        onCloseResult={() => (dismissedGameId = gameId)}
        onConfirmResign={handleConfirmResign}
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
    .err {
        color: #f87171;
        padding: 0.5rem 0.75rem;
    }
</style>

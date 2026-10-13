<script lang="ts">
    import { onDestroy, onMount, tick } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import {
        LoadingState,
        Button,
        GameInfoHeader,
        NameInput,
        PlayerSlotCard,
        WaitingRoomStatusMessage,
        useWaitingRoomSync,
        CollapsibleSidePanel,
        GameInstructionsModal,
        ConfirmationModal,
        REMATCH_WAITING_TEXT
    } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import Board from '$lib/components/Board.svelte';
    import GameInfoPanel from '$lib/components/GameInfoPanel.svelte';
    import ResultDialog from '$lib/components/ResultDialog.svelte';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import { playSoundSafe } from '$lib/client/audio/playSoundSafe';
    import {
        INITIAL_COUNTDOWN_SOUND_STATE,
        stepBarricadeCountdownSound,
        type CountdownSoundState
    } from '$lib/client/countdownSound';
    import { stepTurnExpiry } from '$lib/client/turnExpiry';
    import { formatTurnStatus } from '$lib/client/turnStatus';
    import { shouldCelebrateLiveWin } from '$lib/client/liveWin';
    import {
        isStaleWireUpdate,
        resignedBarricade,
        splitWireBarricadeUpdate,
        type WireBarricadeUpdate
    } from '$lib/client/wireUpdate';
    import { chooseAiMoveAsync, depthFor } from '$lib/game/ai';
    import { applyFullMove, applyPawnMove, applyWall, skipWall } from '$lib/game/rules';
    import { TIMER_WARNING_SECONDS } from '$lib/game/constants';
    import { formatTimer, secsUntilTurnEnd } from '$lib/game/timer';
    import { TUTORIAL_CARDS } from '$lib/tutorialContent';
    import { VERSION } from '$lib/version';
    import { GAME_INSTRUCTIONS_SUBTITLE, GAME_TITLE } from '$lib/config/gameBranding';
    import LegalFooter from '$lib/components/shared/LegalFooter.svelte';
    import type { BarricadeState, Cell, GameRecord, Seat, Wall } from '$lib/game/types';

    const storage = createClientStorage({ prefix: 'bar_' });

    let phase = $state<'loading' | 'waiting' | 'playing' | 'completed' | 'error'>('loading');
    let game = $state<GameRecord | null>(null);
    let barricade = $state<BarricadeState | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let aiBusy = $state(false);
    let aiProgress = $state(0);
    let showAiThinking = $state(false);
    const aiThinkingShowDelayMs = 300;
    let aiSearchLock = false;
    let heardKey = '';
    let travel = $state<{ from: Cell; to: Cell; seat: Seat; at: 'start' | 'end' } | null>(null);
    let previewWall = $state<Wall | null>(null);

    const pawnGlideMs = 450;
    const wallPlaceMs = 260;
    let joining = $state(false);
    let joinError = $state<string | null>(null);
    let moveBusy = $state(false);
    let rematchBusy = $state(false);
    let rematchError = $state<string | null>(null);
    let rematchArriveSentForGameId = $state<string | null>(null);
    let starting = $state(false);
    let showResult = $state(false);
    let resultDismissed = $state(false);
    let sidePanelOpen = $state(false);
    let showInstructionsModal = $state(false);
    let showResignConfirm = $state(false);
    let soundedKey = $state<string | null>(null);
    let loadedGameId: string | null = null;
    let clockTick = $state(0);
    let clockTickId: ReturnType<typeof setInterval> | null = null;
    let turnExpiryFlags = { expiredSessionKey: null as string | null };
    let countdownSoundState: CountdownSoundState = INITIAL_COUNTDOWN_SOUND_STATE;

    const gameId = $derived($page.params.gameId as string);
    const isHost = $derived(mySlotIndex !== null && game != null && mySlotIndex === (game.hostSlotIndex ?? 0));
    const myTurn = $derived(
        barricade !== null &&
            mySlotIndex !== null &&
            barricade.winner === null &&
            barricade.currentPlayer === mySlotIndex &&
            !aiBusy &&
            !moveBusy
    );
    const secsRemaining = $derived.by(() => {
        clockTick;
        const g = game;
        if (!g || g.status !== 'ACTIVE' || g.turnEndsAt == null || phase !== 'playing') {
            return null;
        }
        return secsUntilTurnEnd(g.turnEndsAt);
    });
    const timerWarning = $derived(
        secsRemaining != null && secsRemaining > 0 && secsRemaining <= TIMER_WARNING_SECONDS
    );

    /** Keep wall targets mounted during placement animation so the board does not reflow. */
    const boardInteractive = $derived(
        phase === 'playing' &&
            mySlotIndex !== null &&
            barricade !== null &&
            barricade.winner === null &&
            barricade.currentPlayer === mySlotIndex &&
            !aiBusy &&
            (!moveBusy || previewWall !== null)
    );

    const turnStatusText = $derived.by(() => {
        const state = barricade;
        const g = game;
        const slot = mySlotIndex;
        if (!state || !g) return '';
        return formatTurnStatus(state, g.players, slot);
    });

    const hasAiPlayer = $derived(game?.players.some(p => p.isAI) ?? false);
    /** Fixed slot so the board does not reflow when the AI progress bar appears. */
    const reserveAiThinkingBar = $derived(
        hasAiPlayer &&
            phase === 'playing' &&
            barricade !== null &&
            barricade.winner === null
    );
    const aiThinkingBarActive = $derived(showAiThinking && barricade?.phase === 'pawn');

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        if (phase === 'waiting') return 'waiting';
        if (phase === 'playing' || phase === 'completed') return 'playing';
        return 'none';
    }

    function playResultSound(winner: number) {
        const key = `${gameId}:${winner}`;
        if (soundedKey === key) return;
        soundedKey = key;
        if (typeof window === 'undefined') return;
        const localWon = mySlotIndex === null || mySlotIndex === winner;
        const sound = localWon ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST;
        audioSystem.playSound(sound).catch(() => {});
    }

    function playCue(sound: typeof SOUNDS.PAWN_MOVE | typeof SOUNDS.WALL) {
        if (typeof window === 'undefined') return;
        audioSystem.playSound(sound).catch(() => {});
    }

    function changeKey(state: BarricadeState): string {
        const pawns = state.pawns.map(pair => pair.map(cell => `${cell.r},${cell.c}`).join(';')).join('|');
        const walls = state.walls
            .map(wall => `${wall.orientation}:${wall.r},${wall.c}`)
            .sort()
            .join('|');
        return `${pawns}#${walls}`;
    }

    function predictedKey(state: BarricadeState, from: Cell, to: Cell, wall: Wall | null): string {
        const pawns: BarricadeState['pawns'] = [
            [{ ...state.pawns[0][0] }, { ...state.pawns[0][1] }],
            [{ ...state.pawns[1][0] }, { ...state.pawns[1][1] }]
        ];
        for (const pair of pawns) {
            for (const cell of pair) {
                if (cell.r === from.r && cell.c === from.c) {
                    cell.r = to.r;
                    cell.c = to.c;
                }
            }
        }
        const walls = wall ? [...state.walls, wall] : state.walls;
        return changeKey({ ...state, pawns, walls });
    }

    function keyWithWall(state: BarricadeState, wall: Wall): string {
        return changeKey({ ...state, walls: [...state.walls, wall] });
    }

    function noteMotion(prev: BarricadeState | null, next: BarricadeState) {
        if (!prev || (phase !== 'playing' && phase !== 'completed')) {
            heardKey = changeKey(next);
            return;
        }
        const key = changeKey(next);
        if (key === heardKey) return;
        let moved = false;
        for (let seat = 0; seat < 2; seat++) {
            for (let index = 0; index < 2; index++) {
                const before = prev.pawns[seat][index];
                const after = next.pawns[seat][index];
                if (before.r !== after.r || before.c !== after.c) moved = true;
            }
        }
        const walled = next.walls.length > prev.walls.length;
        if (!moved && !walled) return;
        heardKey = key;
        if (moved) playCue(SOUNDS.PAWN_MOVE);
        if (walled) playCue(SOUNDS.WALL);
    }

    function wait(ms: number) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    async function glidePawn(from: Cell, to: Cell, seat: Seat) {
        playCue(SOUNDS.PAWN_MOVE);
        travel = { from, to, seat, at: 'start' };
        await tick();
        await wait(30);
        travel = { from, to, seat, at: 'end' };
        await wait(pawnGlideMs);
    }

    async function showWall(wall: Wall) {
        playCue(SOUNDS.WALL);
        previewWall = wall;
        await wait(wallPlaceMs);
    }

    /** Dialog and fanfare only when a home is reached during this visit, not on reload. */
    function noteLiveWin(next: BarricadeState) {
        if (
            !shouldCelebrateLiveWin({
                phase,
                previous: barricade,
                next,
                showResult,
                resultDismissed
            })
        ) {
            return;
        }
        if (!resultDismissed) showResult = true;
        playResultSound(next.winner!);
    }

    function stageLocalBarricade(next: BarricadeState) {
        noteLiveWin(next);
        heardKey = changeKey(next);
        barricade = next;
        if (next.winner !== null) {
            phase = 'completed';
            if (game?.status === 'ACTIVE') {
                game = { ...game, status: 'COMPLETED', barricade: next, turnEndsAt: null };
            }
        }
    }

    function shouldSkipIncomingRecord(data: GameRecord, silent: boolean): boolean {
        if (!silent) return false;
        if (moveBusy || aiBusy) return true;
        if (game?.lastUpdateAt != null && data.lastUpdateAt < game.lastUpdateAt) return true;
        return false;
    }

    function applyRecord(data: GameRecord, opts?: { silent?: boolean }) {
        const silent = opts?.silent === true;
        if (shouldSkipIncomingRecord(data, silent)) return;
        const prev = barricade;
        noteLiveWin(data.barricade);
        noteMotion(prev, data.barricade);
        game = data;
        barricade = data.barricade;
        if (data.status === 'PENDING') phase = 'waiting';
        else if (data.status === 'COMPLETED' || data.barricade.winner !== null) phase = 'completed';
        else phase = 'playing';
    }

    async function handleWsGameUpdate(raw: WireBarricadeUpdate) {
        if (!raw || typeof raw !== 'object' || !('pawns' in raw)) return;
        const { state: next, status, rematchGameId, turnEndsAt, lastUpdateAt } = splitWireBarricadeUpdate(raw);
        if (isStaleWireUpdate(lastUpdateAt, game?.lastUpdateAt)) return;
        noteLiveWin(next);
        noteMotion(barricade, next);
        barricade = next;
        if (game) {
            const nextStatus =
                status === 'PENDING' || status === 'ACTIVE' || status === 'COMPLETED' ? status : game.status;
            game = {
                ...game,
                status: nextStatus,
                barricade: next,
                ...(lastUpdateAt !== undefined ? { lastUpdateAt } : {}),
                ...(turnEndsAt !== undefined ? { turnEndsAt } : {}),
                ...(rematchGameId ? { rematchGameId } : {})
            };
        }
        if (next.winner !== null || status === 'COMPLETED') phase = 'completed';
        await tick();
    }

    useWaitingRoomSync<WireBarricadeUpdate>({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (mySlotIndex !== null ? String(mySlotIndex) : undefined),
        enabled: () => phase === 'waiting' || phase === 'playing' || phase === 'completed',
        pollMode: syncPollMode,
        fetchState: () => loadGame({ silent: true }),
        onGameUpdate: handleWsGameUpdate,
        onConnectionChange: connected => {
            wsConnected = connected;
        }
    });

    const slotLabel = (slotIndex: number) => (slotIndex === 0 ? 'Amber' : 'Cyan');

    function getSlotInfo(slotIndex: number) {
        if (!game) return { type: 'disabled' as const, name: '', canJoin: false, color: '#6b7280' };
        const p = game.players.find(x => x.slotIndex === slotIndex);
        const host = game.hostSlotIndex ?? 0;
        if (!p?.name) {
            return { type: 'open' as const, name: 'Empty', canJoin: false, color: '#10b981', isCurrentPlayer: false };
        }
        if (p.isAI) {
            return {
                type: 'ai' as const,
                name: p.name,
                canJoin: false,
                color: p.color,
                isCurrentPlayer: mySlotIndex === slotIndex
            };
        }
        if (slotIndex === host) {
            return {
                type: 'creator' as const,
                name: p.name,
                canJoin: false,
                color: p.color,
                isCurrentPlayer: mySlotIndex === slotIndex
            };
        }
        return {
            type: 'taken' as const,
            name: p.name,
            canJoin: false,
            color: p.color,
            isCurrentPlayer: mySlotIndex === slotIndex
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
            mySlotIndex = creator?.playerSlotIndex ?? mySlotIndex;
            applyRecord(data, { silent });
        } catch (e) {
            if (!silent) {
                error = e instanceof Error ? e.message : 'Failed to load game';
                phase = 'error';
            }
        }
    }

    async function send(body: {
        type: 'pawn' | 'wall' | 'skip' | 'ai';
        from?: Cell;
        to?: Cell;
        wall?: Wall;
        playerSlotIndex?: number;
    }) {
        const api = new GameApiClient(gameId);
        const res = await api.act(body);
        noteLiveWin(res.gameState);
        noteMotion(barricade, res.gameState);
        barricade = res.gameState;
        if (res.game) game = res.game;
        else if (game) game = { ...game, status: res.status as GameRecord['status'], barricade: res.gameState };
        phase = res.status === 'COMPLETED' || res.gameState.winner !== null ? 'completed' : 'playing';
        await tick();
    }

    async function handlePawn(from: Cell, to: Cell, gesture: 'drag' | 'click' = 'click') {
        if (!myTurn || mySlotIndex === null || moveBusy) return;
        moveBusy = true;
        error = null;
        const seat = mySlotIndex as Seat;
        try {
            if (barricade) heardKey = predictedKey(barricade, from, to, null);
            if (gesture === 'drag') {
                playCue(SOUNDS.PAWN_MOVE);
                if (barricade) {
                    stageLocalBarricade(applyPawnMove(barricade, from, to));
                    await tick();
                }
            } else {
                await glidePawn(from, to, seat);
                travel = null;
                if (barricade) {
                    stageLocalBarricade(applyPawnMove(barricade, from, to));
                    await tick();
                }
            }
            await send({ type: 'pawn', from, to, playerSlotIndex: seat });
        } catch (e) {
            error = e instanceof Error ? e.message : 'Move failed';
            if (barricade) heardKey = changeKey(barricade);
        } finally {
            travel = null;
            moveBusy = false;
        }
    }

    async function skipWallTurn() {
        if (!myTurn || mySlotIndex === null || moveBusy || barricade?.phase !== 'wall') return;
        moveBusy = true;
        error = null;
        try {
            if (barricade) {
                stageLocalBarricade(skipWall(barricade));
                await tick();
            }
            await send({ type: 'skip', playerSlotIndex: mySlotIndex });
        } catch (e) {
            error = e instanceof Error ? e.message : 'Could not skip the wall';
        } finally {
            moveBusy = false;
        }
    }

    function handleEscape(event: KeyboardEvent) {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        if (showResult || showInstructionsModal || showResignConfirm || sidePanelOpen) return;
        if (typeof document !== 'undefined' && document.querySelector('[role="dialog"], [aria-modal="true"]')) return;
        const target = event.target;
        if (target instanceof Element && target.closest('[role="dialog"], [aria-modal="true"]')) return;
        if (barricade?.phase !== 'wall' || phase !== 'playing') return;
        event.preventDefault();
        event.stopPropagation();
        void skipWallTurn();
    }

    onMount(() => {
        const onKey = (event: KeyboardEvent) => handleEscape(event);
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    });

    function handleWallBlocked(message: string) {
        error = message;
    }

    async function handleWall(wall: Wall) {
        if (!myTurn || mySlotIndex === null || moveBusy) return;
        moveBusy = true;
        error = null;
        try {
            if (barricade) heardKey = keyWithWall(barricade, wall);
            await showWall(wall);
            previewWall = null;
            if (barricade) {
                stageLocalBarricade(applyWall(barricade, wall));
                await tick();
            }
            await send({ type: 'wall', wall, playerSlotIndex: mySlotIndex });
        } catch (e) {
            error = e instanceof Error ? e.message : 'Wall failed';
            if (barricade) heardKey = changeKey(barricade);
        } finally {
            previewWall = null;
            moveBusy = false;
        }
    }

    $effect(() => {
        const s = barricade;
        const g = game;
        if (!s || !g || phase !== 'playing' || g.status !== 'ACTIVE') return;
        if (s.phase !== 'pawn' || s.winner !== null) return;
        const actor = g.players.find(p => p.slotIndex === s.currentPlayer);
        if (!actor?.isAI || aiSearchLock || moveBusy || mySlotIndex === null) return;
        aiSearchLock = true;
        aiBusy = true;
        aiProgress = 0;
        showAiThinking = false;
        const slot = s.currentPlayer;
        const depth = depthFor(actor.aiDifficulty ?? 'medium');
        const thinkingTimer = setTimeout(() => {
            showAiThinking = true;
        }, aiThinkingShowDelayMs);
        void (async () => {
            try {
                await new Promise(resolve => setTimeout(resolve, 0));
                if (!barricade || barricade.currentPlayer !== slot || barricade.phase !== 'pawn') return;
                const move = await chooseAiMoveAsync(s, depth, fraction => {
                    aiProgress = fraction;
                });
                if (!barricade || barricade.currentPlayer !== slot || barricade.phase !== 'pawn') return;
                clearTimeout(thinkingTimer);
                showAiThinking = false;
                aiProgress = 1;
                aiBusy = false;
                heardKey = predictedKey(barricade, move.from, move.to, move.wall);
                await glidePawn(move.from, move.to, slot);
                if (move.wall) await showWall(move.wall);
                travel = null;
                previewWall = null;
                const applied = applyFullMove(s, move);
                stageLocalBarricade(applied);
                await tick();
                if (!barricade || changeKey(barricade) !== changeKey(applied)) return;
                await send({
                    type: 'ai',
                    from: move.from,
                    to: move.to,
                    ...(move.wall ? { wall: move.wall } : {}),
                    playerSlotIndex: slot
                });
            } catch (e) {
                const message = e instanceof Error ? e.message : 'AI move failed';
                if (message === 'Not an AI turn') {
                    await loadGame({ silent: true });
                } else {
                    error = message;
                }
            } finally {
                clearTimeout(thinkingTimer);
                showAiThinking = false;
                if (barricade && heardKey !== changeKey(barricade)) heardKey = changeKey(barricade);
                travel = null;
                previewWall = null;
                aiSearchLock = false;
                aiBusy = false;
                aiProgress = 0;
            }
        })();
    });

    async function handleJoinFromDeepLink(name: string) {
        if (joining) return;
        joining = true;
        joinError = null;
        try {
            const result = await GameApiClient.joinGame(gameId, name);
            storage.savePlayerName(name);
            storage.saveGameCreator(gameId, {
                playerId: String(result.player.slotIndex),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name
            });
            mySlotIndex = result.player.slotIndex;
            await loadGame({ silent: true });
        } catch (e) {
            joinError = e instanceof Error ? e.message : 'Failed to join game';
        } finally {
            joining = false;
        }
    }

    function resetClientPlayState() {
        rematchBusy = false;
        rematchError = null;
        rematchArriveSentForGameId = null;
        starting = false;
        aiBusy = false;
        showAiThinking = false;
        moveBusy = false;
        error = null;
        showResult = false;
        resultDismissed = false;
        showInstructionsModal = false;
        showResignConfirm = false;
        sidePanelOpen = false;
        soundedKey = null;
    }

    async function confirmResign() {
        showResignConfirm = false;
        if (game?.status !== 'ACTIVE' || (mySlotIndex !== 0 && mySlotIndex !== 1) || !barricade) return;
        error = null;
        const slot = mySlotIndex as 0 | 1;
        stageLocalBarricade(resignedBarricade(barricade, slot));
        if (game) game = { ...game, status: 'COMPLETED', barricade, turnEndsAt: null };
        await tick();
        try {
            const api = new GameApiClient(gameId);
            const res = await api.resign(slot);
            noteLiveWin(res.gameState);
            barricade = res.gameState;
            if (res.game) game = res.game;
            else if (game) game = { ...game, status: 'COMPLETED', barricade: res.gameState };
            phase = 'completed';
            await tick();
        } catch (e) {
            error = e instanceof Error ? e.message : 'Resign failed';
            await loadGame({ silent: true });
        }
    }

    function persistSeatForRematch(rematchId: string) {
        const seat = mySlotIndex !== null ? game?.players.find(p => p.slotIndex === mySlotIndex) : undefined;
        const named = seat?.name.trim()
            ? seat
            : game?.players.find(p => p.name.trim() && p.name.trim() === (storage.loadPlayerName() ?? '').trim());
        if (named?.name.trim()) {
            storage.saveGameCreator(rematchId, {
                playerId: String(named.slotIndex),
                playerSlotIndex: named.slotIndex,
                playerName: named.name
            });
            storage.savePlayerName(named.name);
        }
    }

    async function enterRematchGame(rematchId: string) {
        persistSeatForRematch(rematchId);
        rematchError = null;
        await goto(`/game/${rematchId}`);
        loadedGameId = rematchId;
        resetClientPlayState();
        await loadGame();
    }

    async function handleRematch() {
        if (!game || mySlotIndex === null || rematchBusy) return;
        rematchBusy = true;
        rematchError = null;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.rematch(mySlotIndex);
            game = { ...game, rematchGameId: result.rematchGameId };
            await enterRematchGame(result.rematchGameId);
        } catch (e) {
            rematchError = e instanceof Error ? e.message : 'Failed to start rematch';
        } finally {
            rematchBusy = false;
        }
    }

    async function handleJoinRematch() {
        if (!game || mySlotIndex === null || rematchBusy) {
            if (!game?.rematchGameId) rematchError = 'Rematch is not ready yet';
            return;
        }
        if (!game.rematchGameId) {
            rematchError = 'Rematch is not ready yet';
            return;
        }
        rematchBusy = true;
        rematchError = null;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.rematch(mySlotIndex);
            game = { ...game, rematchGameId: result.rematchGameId };
            await enterRematchGame(result.rematchGameId);
        } catch (e) {
            rematchError = e instanceof Error ? e.message : 'Failed to join rematch';
        } finally {
            rematchBusy = false;
        }
    }

    async function announceRematchArrival(slot: number) {
        try {
            const api = new GameApiClient(gameId);
            const result = await api.arrive(slot);
            if (result.game) {
                game = result.game;
                if (result.game.status === 'ACTIVE' || result.started) {
                    barricade = result.game.barricade;
                    phase = 'playing';
                }
            }
        } catch {
            rematchArriveSentForGameId = null;
            await loadGame({ silent: true });
        }
    }

    async function handleHostStart() {
        if (!game || mySlotIndex === null) return;
        starting = true;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.start(mySlotIndex);
            game = result.game;
            barricade = result.game.barricade;
            phase = 'playing';
        } catch (e) {
            error = e instanceof Error ? e.message : 'Failed to start';
        } finally {
            starting = false;
        }
    }

    $effect(() => {
        const g = game;
        const slot = mySlotIndex;
        if (!g || phase !== 'waiting' || slot === null) return;
        if (g.status !== 'PENDING') return;
        if (g.rematchArrivedSlots === undefined) return;
        if (rematchArriveSentForGameId === g.gameId) return;
        rematchArriveSentForGameId = g.gameId;
        void announceRematchArrival(slot);
    });

    $effect(() => {
        const id = gameId;
        if (!id || id === loadedGameId) return;
        loadedGameId = id;
        resetClientPlayState();
        void loadGame();
    });

    $effect(() => {
        if (typeof window === 'undefined') return;
        clockTick;
        const g = game;
        if (g) {
            const { state, action } = stepBarricadeCountdownSound(countdownSoundState, {
                currentTick: clockTick,
                game: g,
                uiPhase: phase,
                mySlotIndex
            });
            countdownSoundState = state;
            if (action === 'tick') playSoundSafe(audioSystem, SOUNDS.ALMOST_OUT_OF_TIME);
            if (action === 'timeUp') playSoundSafe(audioSystem, SOUNDS.OUT_OF_TIME);
        }
        const next = stepTurnExpiry(game, turnExpiryFlags);
        turnExpiryFlags = next;
        if (next.shouldReload) {
            void loadGame({ silent: true });
        }
    });

    onMount(() => {
        clockTickId = setInterval(() => clockTick++, 1000);
    });

    onDestroy(() => {
        if (clockTickId) clearInterval(clockTickId);
    });
</script>

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle={GAME_TITLE}
        subtitle={GAME_INSTRUCTIONS_SUBTITLE}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    >
        {#snippet legalFooter()}
            <LegalFooter />
        {/snippet}
    </GameInstructionsModal>
{/if}

{#if showResignConfirm}
    <ConfirmationModal
        isOpen={showResignConfirm}
        title="Resign?"
        message="Are you sure you want to resign? Your opponent will win the game."
        confirmText="Resign"
        onconfirm={confirmResign}
        oncancel={() => (showResignConfirm = false)}
    />
{/if}

{#if phase === 'loading'}
    <div class="game-page">
        <LoadingState loading={true} loadingText="Loading game..." />
    </div>
{:else if phase === 'error'}
    <div class="game-page">
        <p class="error">{error}</p>
        <Button variant="secondary" onclick={() => goto('/')}>Back to home</Button>
    </div>
{:else if phase === 'waiting' && game}
    <div class="game-page" data-testid="waiting-room">
        <GameInfoHeader
            {gameId}
            playerCount={game.players.filter(p => p.name).length}
            maxPlayers={2}
            isConnected={wsConnected}
        />
        <WaitingRoomStatusMessage
            openSlotsCount={2 - game.players.filter(p => p.name).length}
            {gameId}
            waitingText={game.rematchArrivedSlots !== undefined
                ? REMATCH_WAITING_TEXT
                : 'Waiting for the other player to join...'}
        />
        {#if mySlotIndex === null && game.players.some(p => !p.name)}
            <NameInput
                title="Join this game"
                buttonText="Join game"
                initialName={storage.loadPlayerName() ?? ''}
                loading={joining}
                error={joinError}
                onsubmit={({ name }) => handleJoinFromDeepLink(name)}
            />
        {/if}
        <div class="slots">
            {#each [0, 1] as slotIndex}
                <PlayerSlotCard {slotIndex} slotInfo={getSlotInfo(slotIndex)} {slotLabel} />
            {/each}
        </div>
        {#if isHost && game.rematchArrivedSlots !== undefined}
            <Button variant="primary" onclick={handleHostStart} disabled={starting}>
                {starting ? 'Starting…' : 'Start game'}
            </Button>
        {/if}
        <Button variant="secondary" onclick={() => goto('/')}>Leave</Button>
    </div>
{:else if (phase === 'playing' || phase === 'completed') && game && barricade}
    {@const g = game}
    {@const board = barricade}
    {@const isGameOver = phase === 'completed' || board.winner !== null}
    <div class="game-interface" data-testid="game-interface">
        <CollapsibleSidePanel bind:open={sidePanelOpen} mainClass="barricade-main">
            {#snippet panel()}
                <GameInfoPanel
                    game={g}
                    {mySlotIndex}
                    isConnected={wsConnected}
                    {isGameOver}
                    activeSlot={board.currentPlayer}
                    {secsRemaining}
                    {rematchBusy}
                    {rematchError}
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructionsModal = true;
                    }}
                    onResign={mySlotIndex !== null && !isGameOver
                        ? () => {
                              sidePanelOpen = false;
                              showResignConfirm = true;
                          }
                        : undefined}
                    onLeave={() => goto('/')}
                    onRematch={mySlotIndex !== null ? handleRematch : undefined}
                    onJoinRematch={g.rematchGameId ? handleJoinRematch : undefined}
                />
            {/snippet}
            {#snippet main()}
                <div class="play-column">
                    <header class="play-head">
                        {#if board.winner === null || !showResult}
                            <p data-testid="turn-status">{turnStatusText}</p>
                        {/if}
                        {#if secsRemaining != null}
                            <p
                                class="header-timer"
                                class:warning={timerWarning}
                                data-testid="header-turn-timer"
                            >
                                {formatTimer(secsRemaining)}
                            </p>
                        {/if}
                        {#if error}
                            <p class="error">{error}</p>
                        {/if}
                    </header>
                    {#if reserveAiThinkingBar}
                        <div
                            class="thinking"
                            class:thinking--idle={!aiThinkingBarActive}
                            data-testid="ai-thinking"
                            role={aiThinkingBarActive ? 'status' : undefined}
                            aria-live={aiThinkingBarActive ? 'polite' : undefined}
                            aria-hidden={aiThinkingBarActive ? undefined : true}
                        >
                            <p class="thinking-label">Computer is thinking… {Math.round(aiProgress * 100)}%</p>
                            <div
                                class="thinking-track"
                                role="progressbar"
                                aria-label="Computer is thinking"
                                aria-valuemin="0"
                                aria-valuemax="100"
                                aria-valuenow={Math.round(aiProgress * 100)}
                            >
                                <div class="thinking-fill" style:width="{aiProgress * 100}%"></div>
                            </div>
                        </div>
                    {/if}
                    <div class="board-stage">
                        <Board
                            position={board}
                            interactive={boardInteractive}
                            {travel}
                            {previewWall}
                            onPawn={handlePawn}
                            onWall={handleWall}
                            onWallBlocked={handleWallBlocked}
                        />
                    </div>
                </div>
            {/snippet}
        </CollapsibleSidePanel>
        {#if showResult && board.winner !== null}
            {@const winnerSlot = board.winner}
            <ResultDialog
                winnerName={g.players.find(p => p.slotIndex === winnerSlot)?.name || 'Player'}
                localWon={mySlotIndex !== null && mySlotIndex === winnerSlot}
                hasRematch={Boolean(g.rematchGameId)}
                {rematchBusy}
                {rematchError}
                onRematch={mySlotIndex !== null ? handleRematch : undefined}
                onJoinRematch={g.rematchGameId ? handleJoinRematch : undefined}
                onClose={() => {
                    showResult = false;
                    resultDismissed = true;
                }}
            />
        {/if}
    </div>
{/if}

<style>
    .game-page {
        flex: 1 0 auto;
        min-height: 100%;
        padding: 1rem;
        display: flex;
        flex-direction: column;
        gap: 1rem;
        max-width: 48rem;
        margin: 0 auto;
        box-sizing: border-box;
    }
    .game-interface {
        position: relative;
        box-sizing: border-box;
        flex: 1 1 auto;
        width: 100%;
        height: 100%;
        min-height: 0;
        max-width: none;
        overflow: hidden;
        display: flex;
        flex-direction: column;
    }
    .game-interface :global(.collapsible-root),
    .game-interface :global(.collapsible-layout),
    .game-interface :global(.barricade-main) {
        width: 100%;
        height: 100%;
        min-width: 0;
        min-height: 0;
    }
    .play-column {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        height: 100%;
        min-height: 0;
        padding: 1rem;
        box-sizing: border-box;
    }
    .play-head,
    .thinking {
        flex-shrink: 0;
    }
    .play-head {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: 0.5rem 1rem;
    }
    .play-head p {
        margin: 0;
    }
    .header-timer {
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: #fbbf24;
        font-size: 1.1rem;
    }
    .header-timer.warning {
        color: #f87171;
    }
    .thinking {
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
        flex-shrink: 0;
    }
    .thinking--idle {
        visibility: hidden;
    }
    .thinking-label {
        margin: 0;
        color: #e2e8f0;
        font-size: 0.95rem;
    }
    .thinking-track {
        height: 0.5rem;
        border-radius: 999px;
        background: #1e293b;
        border: 1px solid #334155;
        overflow: hidden;
    }
    .thinking-fill {
        height: 100%;
        background: var(--game-accent);
        border-radius: 999px;
        transition: width 80ms linear;
    }
    .board-stage {
        flex: 1 1 auto;
        min-width: 0;
        min-height: 0;
        display: flex;
        flex-direction: column;
    }
    .slots {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.75rem;
    }
    .play-head p {
        margin: 0;
        color: #cbd5e1;
    }
    .error {
        color: #fca5a5;
    }
</style>

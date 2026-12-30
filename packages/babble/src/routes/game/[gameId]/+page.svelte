<script lang="ts">
    import { onDestroy, onMount } from 'svelte';
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import {
        LoadingState,
        Button,
        Spinner,
        CollapsibleSidePanel,
        ConfirmationModal,
        GameInstructionsModal,
        TurnBanner,
        useNamedSeatGameRoom,
        useWaitingRoomSync,
        useRematchNavigation,
        playPath,
        type TurnBannerPlayer
    } from 'shared-ui';
    import { TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { GAME_INSTRUCTIONS_SUBTITLE, GAME_TITLE } from '#lib/config/gameBranding.js';
    import LegalFooter from '#lib/components/shared/LegalFooter.svelte';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient, type ActionResponse } from '#lib/GameApiClient.js';
    import { gameFromActionResponse } from '#lib/client/actionResponse.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import type { GameRecord, MoveRecord } from '#lib/game/types.js';
    import BabbleBoard from '#lib/components/board/BabbleBoard.svelte';
    import BabbleRack from '#lib/components/board/BabbleRack.svelte';
    import BabbleWaitingRoom from '#lib/components/BabbleWaitingRoom.svelte';
    import { LOBBY_HOME_PATH } from 'shared-ui';
    import { playWindows } from '#lib/config/playWindows.js';
    import ScoreFloat from '#lib/components/fx/ScoreFloat.svelte';
    import GameInfoPanel from '#lib/components/panels/GameInfoPanel.svelte';
    import GameSummaryDialog from '#lib/components/GameSummaryDialog.svelte';
    import type { HintPlay } from '#lib/game/hints/moveFinder.js';
    import { matchHintIndex, resolveHintPreview } from '#lib/game/hints/hintPreview.js';
    import {
        confirmBlankOnDraft,
        draftMatchesHint,
        draftToPlacements,
        toggleHintDraft,
        placeTileOnCell,
        rackTilesAvailable,
        syncDraftForActor,
        type BlankPrompt,
        type DraftMap
    } from '#lib/game/ui/draftBoard.js';
    import { mergeRackOrder, orderTiles, reorderVisibleTiles } from '#lib/game/ui/rackOrder.js';
    import { hintsForTurn, retainSelectedHint } from '#lib/game/ui/hintClient.js';
    import { canAct, joinBabbleGame } from '#lib/client/playerSession.js';
    import { getErrorMessage } from '#lib/errorMessage.js';
    import { audioSystem, SOUNDS, playSoundSafe } from '#lib/client/audio/index.js';
    import {
        INITIAL_COUNTDOWN_SOUND_STATE,
        stepBabbleCountdownSound,
        type CountdownSoundState
    } from '#lib/client/countdownSound.js';
    import { stepTurnExpiry } from '#lib/client/turnExpiry.js';
    import { decideStallSync, mergeRemoteGameUpdate } from '#lib/client/remoteGameSync.js';
    import { COUNTDOWN_WARNING_SECONDS, TURN_BANNER_MS } from '#lib/game/constants.js';
    import { formatTimer, secsUntilTurnEnd } from '#lib/game/timer.js';

    const storage = createClientStorage({ prefix: 'babble_' });
    /** Ignore HTTP refetches that are older than the last applied snapshot (esp. after COMPLETED). */
    let lastAppliedGame: GameRecord | null = null;
    let lastSyncAtMs = $state(Date.now());
    let syncStale = $state(false);
    let stallCheckId: ReturnType<typeof setInterval> | null = null;

    let wsConnected = $state(false);
    let starting = $state(false);
    let actionError = $state<string | null>(null);
    let actionPending = $state(false);
    let toast = $state<string | null>(null);
    let toastTimer: ReturnType<typeof setTimeout> | null = null;
    let showQuitConfirm = $state(false);
    let showInstructionsModal = $state(false);
    let showGameSummary = $state(false);
    let sidePanelOpen = $state(false);
    let exchanging = $state(false);
    let rematchArriveSentForGameId = $state<string | null>(null);

    /** Private draft: cell key -> tile + blankAs */
    let draft = $state<DraftMap>({});
    /** Preferred rack tile order (client-local; rearrange via drag). */
    let rackOrderIds = $state<string[]>([]);
    let selectedIds = $state<string[]>([]);
    let dragTileId = $state<string | null>(null);
    let blankPrompt = $state<BlankPrompt | null>(null);
    let blankLetter = $state('A');

    let hints = $state<HintPlay[]>([]);
    /** Selected top-play preview; kept as the play itself so WS polls don't wipe it. */
    let selectedHint = $state<HintPlay | null>(null);

    let tick = $state(0);
    let tickId: ReturnType<typeof setInterval> | null = null;
    let countdownSoundState: CountdownSoundState = INITIAL_COUNTDOWN_SOUND_STATE;
    let turnExpiryFlags = { expiredSessionKey: null as string | null };

    let bannerPlayer = $state<TurnBannerPlayer | null>(null);
    let bannerText = $state<string | undefined>(undefined);
    let showTurnBanner = $state(false);
    let lastBannerSlot: number | null = null;

    /** Score pop FX (+N from word → score, then glow) */
    let glowingSlot = $state<number | null>(null);
    let scoreFloat = $state<{
        id: number;
        fromX: number;
        fromY: number;
        toX: number;
        toY: number;
        text: string;
        slotIndex: number;
    } | null>(null);
    let seenMoveAt: number | null = null;
    let scoreFxGameId: string | null = null;
    let glowTimer: ReturnType<typeof setTimeout> | null = null;
    let floatIdSeq = 0;

    /** Anchor +N near the first letter of the main word (upper-left by default). */
    function floatAnchorNearFirstLetter(
        cells: Array<{ r: number; c: number }>
    ): { x: number; y: number } | null {
        const first = cells[0];
        if (!first) return null;
        const el = document.querySelector(`[data-testid="babble-cell-${first.r}-${first.c}"]`);
        if (!(el instanceof HTMLElement)) return null;
        const rect = el.getBoundingClientRect();
        const padX = Math.max(14, rect.width * 0.55);
        const padY = Math.max(14, rect.height * 0.55);
        // Prefer upper-left; flip when the letter is on the top row and/or left column.
        const x = first.c === 0 ? rect.right + padX * 0.35 : rect.left - padX * 0.2;
        const y = first.r === 0 ? rect.bottom + padY * 0.35 : rect.top - padY * 0.2;
        return { x, y };
    }

    function boardFallbackPoint(): { x: number; y: number } {
        const board = document.querySelector('[data-testid="babble-board"]');
        if (board instanceof HTMLElement) {
            const rect = board.getBoundingClientRect();
            return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        }
        return { x: window.innerWidth * 0.55, y: window.innerHeight * 0.4 };
    }

    const gameId = $derived(page.params.gameId as string);
    const blankLetterValid = $derived(/^[A-Za-z]$/.test(blankLetter.trim()));

    const room = useNamedSeatGameRoom<GameRecord>({
        gameId: () => gameId,
        // A remembered name prefills the form, but only a room record can resume a seat.
        storage: { ...storage, loadPlayerName: () => null },
        fetchGame: async slot => {
            const data = await new GameApiClient(gameId).getGameState(slot ?? 0);
            return mergeRemoteGameUpdate(lastAppliedGame, data, slot);
        },
        joinGame: (id, name) => joinBabbleGame(storage, id, name).then(r => ({ player: r.player })),
        persistSlotOnNameMatch: true,
        getErrorMessage,
        onAfterLoad: ({ uiPhase, previousUiPhase, game }) => {
            lastAppliedGame = game;
            lastSyncAtMs = Date.now();
            syncStale = false;
            if (previousUiPhase === 'waiting' && uiPhase === 'playing') {
                playSoundSafe(audioSystem, SOUNDS.GAME_STARTED);
            }
            if (previousUiPhase === 'playing' && uiPhase === 'completed') {
                showGameSummary = true;
            }
            if (
                game.status === 'COMPLETED' &&
                previousUiPhase !== 'playing' &&
                previousUiPhase !== 'completed'
            ) {
                showGameSummary = true;
            }
            syncDraftFromGame(game);
            syncRackOrderFromGame(game);
            refreshHints(game);
        }
    });

    const rematch = useRematchNavigation({
        createRematch: async () => {
            if (room.mySlotIndex === null) throw new Error('Not seated');
            const result = await new GameApiClient(gameId).rematch(room.mySlotIndex);
            return result.rematchGameId;
        },
        getRematchGameId: () => room.game?.rematchGameId,
        persistSeat: rematchId => {
            const slot = room.mySlotIndex;
            const seat = slot !== null ? room.game?.players.find(p => p.slotIndex === slot) : undefined;
            if (seat?.name.trim()) {
                storage.saveGameCreator(rematchId, {
                    playerId: String(seat.slotIndex),
                    playerSlotIndex: seat.slotIndex,
                    playerName: seat.name
                });
            }
        },
        gotoGame: rematchId => goto(playPath(rematchId)),
        afterEnter: async () => {
            rematchArriveSentForGameId = null;
            showGameSummary = false;
            await room.loadGame();
        },
        onRematchLinked: rematchGameId => {
            if (room.game) room.game = { ...room.game, rematchGameId };
        },
        onRematchFailed: () => {
            showGameSummary = true;
        }
    });

    async function announceRematchArrival(slot: number) {
        try {
            const result = await new GameApiClient(gameId).arrive(slot);
            if (result.game) {
                room.game = result.game;
            }
            await room.loadGame({ silent: true });
        } catch {
            rematchArriveSentForGameId = null;
            await room.loadGame({ silent: true });
        }
    }

    $effect(() => {
        const g = room.game;
        const slot = room.mySlotIndex;
        if (!g || room.uiPhase !== 'waiting' || slot === null) return;
        if (g.status !== 'PENDING') return;
        if (g.rematchArrivedSlots === undefined) return;
        if (rematchArriveSentForGameId === g.gameId) return;
        rematchArriveSentForGameId = g.gameId;
        void announceRematchArrival(slot);
    });

    const isHost = $derived(
        room.game != null && room.mySlotIndex !== null && room.mySlotIndex === room.game.hostSlotIndex
    );
    const joinedCount = $derived(room.game?.players.filter(p => p.name).length ?? 0);
    const myRack = $derived(
        room.game && room.mySlotIndex !== null
            ? (room.game.babble.racks[String(room.mySlotIndex)] ?? [])
            : []
    );
    const orderedRack = $derived(orderTiles(myRack, rackOrderIds));
    const displayRack = $derived(rackTilesAvailable(orderedRack, draft));
    const canPlay = $derived(
        room.game && room.mySlotIndex !== null ? canAct(room.game, room.mySlotIndex) : false
    );
    const hintIndex = $derived(matchHintIndex(hints, selectedHint));
    const appliedHintIndex = $derived(hints.findIndex(h => draftMatchesHint(draft, h)));
    const preview = $derived(resolveHintPreview(selectedHint, myRack));
    const secsRemaining = $derived.by(() => {
        tick;
        const g = room.game;
        if (!g || g.status !== 'ACTIVE' || g.babble.playMode !== 'turn' || g.babble.turnEndsAt == null) {
            return null;
        }
        return secsUntilTurnEnd(g.babble.turnEndsAt);
    });
    const timerWarning = $derived(
        secsRemaining != null && secsRemaining > 0 && secsRemaining <= COUNTDOWN_WARNING_SECONDS
    );

    function applyRemoteGameUpdate(data: GameRecord) {
        const merged = mergeRemoteGameUpdate(
            lastAppliedGame ?? room.game,
            data,
            room.mySlotIndex
        );
        if (merged === (lastAppliedGame ?? room.game)) return;

        room.game = merged;
        lastAppliedGame = merged;
        lastSyncAtMs = Date.now();
        syncStale = false;

        if (merged.status === 'COMPLETED') {
            room.uiPhase = 'completed';
            showGameSummary = true;
            syncDraftFromGame(merged);
            syncRackOrderFromGame(merged);
            refreshHints(merged);
            return;
        }

        syncDraftFromGame(merged);
        syncRackOrderFromGame(merged);
        // Seat-scoped racks are redacted on the wire — refresh HTTP for the viewer's tiles.
        void room.loadGame({ silent: true });
    }

    function handleWsGameUpdate(data: GameRecord) {
        if (room.uiPhase !== 'playing' && room.uiPhase !== 'completed') return;
        applyRemoteGameUpdate(data);
    }

    useWaitingRoomSync({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (room.mySlotIndex !== null ? String(room.mySlotIndex) : undefined),
        enabled: () =>
            room.uiPhase === 'playing' || room.uiPhase === 'completed',
        pollMode: () => room.syncPollMode(),
        fetchState: () => {
            void room.loadGame({ silent: true });
        },
        onGameUpdate: handleWsGameUpdate,
        onConnectionChange: connected => {
            wsConnected = connected;
            if (connected) {
                lastSyncAtMs = Date.now();
                syncStale = false;
            }
        }
    });

    function popScore(move: MoveRecord) {
        const points = move.scoreReveal?.totalScore ?? move.score;
        if (points == null || points <= 0) return;

        const from =
            floatAnchorNearFirstLetter(
                move.scoreReveal?.words[0]?.cells ?? move.scoreReveal?.newCells ?? []
            ) ?? boardFallbackPoint();

        const scoreEl = document.querySelector(`[data-slot-score="${move.slotIndex}"]`);
        let to = from;
        if (scoreEl instanceof HTMLElement) {
            const rect = scoreEl.getBoundingClientRect();
            to = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        }

        floatIdSeq += 1;
        scoreFloat = {
            id: floatIdSeq,
            fromX: from.x,
            fromY: from.y,
            toX: to.x,
            toY: to.y,
            text: `+${points}`,
            slotIndex: move.slotIndex
        };
    }

    function onScoreFloatArrive() {
        const fx = scoreFloat;
        if (!fx) return;

        playSoundSafe(audioSystem, SOUNDS.SCORE_POP);
        glowingSlot = fx.slotIndex;
        if (glowTimer) clearTimeout(glowTimer);
        glowTimer = setTimeout(() => {
            glowingSlot = null;
            glowTimer = null;
        }, 750);
    }

    function onScoreFloatDone() {
        scoreFloat = null;
    }

    $effect(() => {
        const game = room.game;
        if (!game) return;

        if (scoreFxGameId !== game.gameId) {
            scoreFxGameId = game.gameId;
            seenMoveAt = game.babble.moveHistory.at(-1)?.at ?? null;
            glowingSlot = null;
            scoreFloat = null;
            return;
        }

        const last = game.babble.moveHistory.at(-1);
        if (!last || last.at === seenMoveAt) return;
        seenMoveAt = last.at;
        if (last.kind === 'place' && (last.scoreReveal || last.score != null)) {
            popScore(last);
        }
    });

    function showDraftToast(message: string) {
        if (toastTimer) clearTimeout(toastTimer);
        toast = message;
        toastTimer = setTimeout(() => {
            toast = null;
            toastTimer = null;
        }, 2500);
    }

    function clearPrivateDraft() {
        draft = {};
        selectedIds = [];
        selectedHint = null;
        blankPrompt = null;
        dragTileId = null;
    }

    function syncRackOrderFromGame(game: GameRecord) {
        const rack =
            room.mySlotIndex !== null ? (game.babble.racks[String(room.mySlotIndex)] ?? []) : [];
        rackOrderIds = mergeRackOrder(rackOrderIds, rack);
    }

    function syncDraftFromGame(game: GameRecord) {
        const rack = game.babble.racks[String(room.mySlotIndex)] ?? [];
        const result = syncDraftForActor(
            draft,
            game.babble.board,
            rack,
            canAct(game, room.mySlotIndex)
        );
        draft = result.draft;
        if (result.clearedCount > 0) {
            selectedIds = [];
            selectedHint = null;
            blankPrompt = null;
            dragTileId = null;
            showDraftToast('Board updated — some tiles returned to your rack');
        }
    }

    function refreshHints(game: GameRecord | null = room.game) {
        hints = hintsForTurn(game, room.mySlotIndex);
        const rack =
            game && room.mySlotIndex !== null
                ? (game.babble.racks[String(room.mySlotIndex)] ?? [])
                : [];
        selectedHint = retainSelectedHint(selectedHint, rack);
    }

    function previewHint(index: number) {
        const hint = hints[index];
        if (!hint) return;
        selectedHint = hint;
    }

    function clearHintPreview() {
        selectedHint = null;
    }

    function onDragStart(tileId: string) {
        dragTileId = tileId;
        selectedHint = null;
        if (!selectedIds.includes(tileId)) selectedIds = [tileId];
    }

    function onReorderRack(fromId: string, beforeId: string | null) {
        const visibleIds = displayRack.map(t => t.id);
        rackOrderIds = reorderVisibleTiles(rackOrderIds, visibleIds, fromId, beforeId);
        dragTileId = null;
    }

    function onSelectTile(tileId: string) {
        if (selectedIds.includes(tileId)) {
            selectedIds = selectedIds.filter(id => id !== tileId);
        } else if (exchanging) {
            selectedIds = [...selectedIds, tileId];
        } else {
            selectedIds = [tileId];
        }
    }

    function placeOnCell(row: number, col: number) {
        if (!canPlay || !room.game || exchanging || actionPending) return;
        const result = placeTileOnCell({
            board: room.game.babble.board,
            draft,
            rack: myRack,
            row,
            col,
            tileId: dragTileId ?? selectedIds[0]
        });
        if (result.kind === 'noop') return;
        if (result.kind === 'blank') {
            blankPrompt = result.prompt;
            blankLetter = 'A';
            return;
        }
        draft = result.draft;
        selectedIds = selectedIds.filter(id => id !== result.placedTileId);
        dragTileId = null;
        selectedHint = null;
        playSoundSafe(audioSystem, SOUNDS.TILE_PLACE);
    }

    function confirmBlank() {
        if (!blankPrompt) return;
        try {
            draft = confirmBlankOnDraft(draft, blankPrompt, blankLetter);
            selectedIds = selectedIds.filter(id => id !== blankPrompt!.tile.id);
            blankPrompt = null;
            dragTileId = null;
            actionError = null;
            playSoundSafe(audioSystem, SOUNDS.TILE_PLACE);
        } catch (e) {
            actionError = getErrorMessage(e) || 'Invalid blank letter';
        }
    }

    function recall() {
        clearPrivateDraft();
        actionError = null;
    }

    function clearSelection() {
        selectedIds = [];
    }

    function applyHint(index: number) {
        const hint = hints[index];
        if (!hint || actionPending) return;
        try {
            const next = toggleHintDraft(draft, hint, myRack);
            draft = next;
            selectedIds = [];
            selectedHint = Object.keys(next).length > 0 ? hint : null;
            actionError = null;
        } catch (e) {
            actionError = getErrorMessage(e) || 'Cannot apply hint';
        }
    }

    function rejectMessage(reason: string | undefined, invalidWords?: string[]): string {
        if (invalidWords && invalidWords.length > 0) {
            const words = invalidWords.join(', ');
            return reason ? `${reason} (${words})` : `Invalid words: ${words}`;
        }
        return reason ?? 'Invalid play';
    }

    /** Applies the response's game right away so score and turn change together. */
    function applyActionGame(next: GameRecord | undefined): boolean {
        const game = gameFromActionResponse(room.game, next);
        if (!game) return false;
        room.game = game;
        if (game.status === 'COMPLETED' && room.uiPhase === 'playing') {
            room.uiPhase = 'completed';
            showGameSummary = true;
        }
        syncRackOrderFromGame(game);
        refreshHints(game);
        return true;
    }

    async function runTurnAction(options: {
        send: () => Promise<ActionResponse>;
        rejected: (res: ActionResponse) => string;
        accepted: () => void;
        failed: string;
    }) {
        if (actionPending) return;
        actionPending = true;
        actionError = null;
        try {
            const res = await options.send();
            if (!res.ok) {
                actionError = options.rejected(res);
                return;
            }
            options.accepted();
            const applied = applyActionGame(res.game);
            const refresh = room.loadGame({ silent: true });
            if (!applied) await refresh;
        } catch (e) {
            actionError = getErrorMessage(e) || options.failed;
        } finally {
            actionPending = false;
        }
    }

    async function submitPlay() {
        const slot = room.mySlotIndex;
        if (!room.game || slot === null) return;
        await runTurnAction({
            send: () =>
                new GameApiClient(gameId).place({
                    playerSlotIndex: slot,
                    placements: draftToPlacements(draft)
                }),
            rejected: res => rejectMessage(res.reason, res.invalidWords),
            accepted: () => {
                draft = {};
                selectedIds = [];
            },
            failed: 'Failed to submit'
        });
    }

    async function passTurn() {
        const slot = room.mySlotIndex;
        if (slot === null) return;
        await runTurnAction({
            send: () => new GameApiClient(gameId).pass({ playerSlotIndex: slot }),
            rejected: res => res.reason ?? 'Pass failed',
            accepted: () => {
                draft = {};
            },
            failed: 'Failed to pass'
        });
    }

    async function exchangeTiles() {
        const slot = room.mySlotIndex;
        if (slot === null || selectedIds.length === 0) return;
        await runTurnAction({
            send: () =>
                new GameApiClient(gameId).exchange({ playerSlotIndex: slot, tileIds: selectedIds }),
            rejected: res => res.reason ?? 'Exchange failed',
            accepted: () => {
                draft = {};
                selectedIds = [];
                exchanging = false;
            },
            failed: 'Failed to exchange'
        });
    }

    async function handleHostStart() {
        if (!isHost || room.mySlotIndex === null) return;
        starting = true;
        try {
            await new GameApiClient(gameId).start(room.mySlotIndex);
            await room.loadGame({ silent: true });
        } catch (e) {
            room.error = getErrorMessage(e) || 'Failed to start';
        } finally {
            starting = false;
        }
    }

    $effect(() => {
        const g = room.game;
        if (!g || room.uiPhase !== 'playing' || g.status !== 'ACTIVE' || g.babble.playMode !== 'turn') {
            return;
        }
        const slot = g.babble.currentPlayerSlot;
        if (slot === lastBannerSlot) return;
        const p = g.players.find(pl => pl.slotIndex === slot && pl.name.trim());
        if (!p) return;
        lastBannerSlot = slot;
        bannerPlayer = { name: p.name, slotIndex: p.slotIndex, color: p.color };
        const isMyTurn = room.mySlotIndex !== null && slot === room.mySlotIndex;
        bannerText = isMyTurn ? `${p.name}, it's your turn` : undefined;
        showTurnBanner = true;
        if (isMyTurn) {
            playSoundSafe(audioSystem, SOUNDS.YOUR_TURN);
        }
    });

    $effect(() => {
        if (typeof window === 'undefined') return;
        const currentTick = tick;
        const g = room.game;
        if (!g) return;

        const { state, action } = stepBabbleCountdownSound(countdownSoundState, {
            currentTick,
            game: g,
            uiPhase: room.uiPhase,
            mySlotIndex: room.mySlotIndex
        });
        countdownSoundState = state;
        if (action === 'tick') playSoundSafe(audioSystem, SOUNDS.COUNTDOWN_TICK);
        if (action === 'timeUp') playSoundSafe(audioSystem, SOUNDS.TIME_UP);
    });

    $effect(() => {
        if (typeof window === 'undefined') return;
        tick;
        const next = stepTurnExpiry(room.game, turnExpiryFlags);
        turnExpiryFlags = next;
        if (next.shouldReload) {
            // Recall immediately so staged tiles (e.g. from a top-play click) return
            // to the rack before the timeout-pass round-trip finishes.
            clearPrivateDraft();
            room.loadGame({ silent: true }).catch(() => {});
        }
    });

    onMount(() => {
        void room.loadGame();
        tickId = setInterval(() => tick++, 1000);
        stallCheckId = setInterval(() => {
            const decision = decideStallSync({
                wsConnected,
                gameStatus: room.game?.status,
                msSinceLastSync: Date.now() - lastSyncAtMs
            });
            if (decision.markStale) syncStale = true;
            if (decision.shouldResync) {
                void room.loadGame({ silent: true });
            }
        }, 5_000);
    });

    onDestroy(() => {
        if (tickId) clearInterval(tickId);
        if (stallCheckId) clearInterval(stallCheckId);
        if (toastTimer) clearTimeout(toastTimer);
        if (glowTimer) clearTimeout(glowTimer);
    });
</script>

{#if scoreFloat}
    {#key scoreFloat.id}
        <ScoreFloat
            fromX={scoreFloat.fromX}
            fromY={scoreFloat.fromY}
            toX={scoreFloat.toX}
            toY={scoreFloat.toY}
            text={scoreFloat.text}
            holdMs={500}
            onArrive={onScoreFloatArrive}
            onDone={onScoreFloatDone}
        />
    {/key}
{/if}

{#if showTurnBanner && bannerPlayer}
    {#key bannerPlayer.slotIndex}
        <TurnBanner
            player={bannerPlayer}
            type="turn"
            duration={TURN_BANNER_MS}
            {bannerText}
            onComplete={() => {
                showTurnBanner = false;
            }}
        />
    {/key}
{/if}

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle={GAME_TITLE}
        subtitle={GAME_INSTRUCTIONS_SUBTITLE}
        userName={room.myPlayerName || undefined}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    >
        {#snippet legalFooter()}
            <LegalFooter />
        {/snippet}
    </GameInstructionsModal>
{/if}

{#if showGameSummary && room.game}
    <GameSummaryDialog
        open={showGameSummary}
        game={room.game}
        onclose={() => (showGameSummary = false)}
        rematchBusy={rematch.rematchBusy}
        rematchError={rematch.rematchError}
        onRematch={() => void rematch.handleRematch()}
        onJoinRematch={room.game.rematchGameId ? () => void rematch.handleJoinRematch() : undefined}
    />
{/if}

{#if showQuitConfirm}
    <ConfirmationModal
        isOpen={showQuitConfirm}
        title="Leave game?"
        message="You can rejoin later with the same name if a seat is still open."
        confirmText="Leave"
        onconfirm={() => goto('/')}
        oncancel={() => (showQuitConfirm = false)}
    />
{/if}

{#if blankPrompt}
    <div class="blank-modal" role="dialog" aria-modal="true">
        <div class="blank-card">
            <h3>Choose blank letter</h3>
            <input maxlength="1" bind:value={blankLetter} data-testid="blank-letter-input" />
            <div class="blank-actions">
                <Button variant="secondary" onclick={() => (blankPrompt = null)}>Cancel</Button>
                <Button variant="primary" disabled={!blankLetterValid} onclick={confirmBlank}>OK</Button>
            </div>
        </div>
    </div>
{/if}

{#if room.uiPhase === 'loading' && !room.game}
    <div class="game-page">
        <LoadingState loading={true} loadingText="Loading Babble…" />
    </div>
{:else if room.uiPhase === 'error' && !room.game}
    <div class="game-page">
        <div class="error">{room.error}</div>
    </div>
{:else if room.game && room.uiPhase === 'waiting'}
    <div class="game-page">
        <BabbleWaitingRoom
            {gameId}
            initialGame={room.game}
            onGameStarted={() => void room.loadGame({ silent: true })}
            onGameLeft={() => void goto(LOBBY_HOME_PATH)}
        />
    </div>
{:else if room.game && (room.uiPhase === 'playing' || room.uiPhase === 'completed')}
    {@const g = room.game}
    {@const isGameOver = room.uiPhase === 'completed' || g.status === 'COMPLETED'}
    <div class="game-interface" data-testid="game-interface">
        <CollapsibleSidePanel bind:open={sidePanelOpen} mainClass="babble-game-main">
            {#snippet panel()}
                <GameInfoPanel
                    game={g}
                    mySlotIndex={room.mySlotIndex}
                    isConnected={wsConnected}
                    {syncStale}
                    {isGameOver}
                    {secsRemaining}
                    {hints}
                    {hintIndex}
                    appliedHintIndex={appliedHintIndex >= 0 ? appliedHintIndex : null}
                    {glowingSlot}
                    onPreviewHint={previewHint}
                    onClearHintPreview={clearHintPreview}
                    onApplyHint={applyHint}
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructionsModal = true;
                    }}
                    onResign={() => {
                        sidePanelOpen = false;
                        showQuitConfirm = true;
                    }}
                    onShowResults={() => {
                        sidePanelOpen = false;
                        showGameSummary = true;
                    }}
                    onLeave={() => goto('/')}
                    rematchBusy={rematch.rematchBusy}
                    rematchError={rematch.rematchError}
                    onRematch={isGameOver ? () => void rematch.handleRematch() : undefined}
                    onJoinRematch={
                        isGameOver && g.rematchGameId ? () => void rematch.handleJoinRematch() : undefined
                    }
                />
            {/snippet}
            {#snippet main()}
                <!-- Outside .play-area so notices take no layout space and stay put when it scrolls. -->
                <div class="notices">
                    {#if toast}
                        <div class="toast" data-testid="draft-toast">{toast}</div>
                    {/if}
                    {#if actionError}
                        <p class="err" role="alert" data-testid="play-error">{actionError}</p>
                    {/if}
                    {#if actionPending}
                        <div class="pending" role="status" data-testid="action-pending">
                            <Spinner size="xs" />
                            <span>Processing your turn…</span>
                        </div>
                    {/if}
                </div>
                <div class="play-area">
                    <div class="play-content">
                        <BabbleBoard
                            board={g.babble.board}
                            premiums={g.babble.premiums}
                            {draft}
                            {preview}
                            onCellDrop={placeOnCell}
                            onCellClick={placeOnCell}
                        />
                        <div class="rack-row">
                            {#if secsRemaining != null}
                                <div
                                    class="turn-timer"
                                    class:warning={timerWarning}
                                    data-testid="rack-turn-timer"
                                    aria-live="polite"
                                >
                                    <span class="timer-text">Time left</span>
                                    <span class="timer-value" class:warning={timerWarning}>
                                        {formatTimer(secsRemaining)}
                                    </span>
                                </div>
                            {/if}
                            <BabbleRack
                                rack={displayRack}
                                {selectedIds}
                                selectDisabled={!canPlay || g.status !== 'ACTIVE'}
                                locked={g.status !== 'ACTIVE'}
                                onSelect={onSelectTile}
                                onDragStart={onDragStart}
                                onReorder={onReorderRack}
                            />
                        </div>
                        <div class="actions">
                            <Button
                                variant="primary"
                                disabled={!canPlay || actionPending || Object.keys(draft).length === 0}
                                title="Commit your drafted tiles to the board and score the play"
                                onclick={submitPlay}
                            >
                                Submit
                            </Button>
                            <Button
                                variant="secondary"
                                disabled={!canPlay || actionPending}
                                title="Skip this turn without playing or exchanging tiles"
                                onclick={passTurn}
                            >
                                Pass
                            </Button>
                            <Button
                                variant="secondary"
                                disabled={!canPlay || actionPending || g.babble.bag.length === 0}
                                title={
                                    exchanging
                                        ? 'Leave exchange mode without trading tiles'
                                        : 'Trade selected rack tiles for new ones from the bag (costs your turn). Click Exchange, select tiles, then Confirm.'
                                }
                                onclick={() => {
                                    exchanging = !exchanging;
                                    selectedIds = [];
                                }}
                            >
                                {exchanging ? 'Cancel exchange' : 'Exchange'}
                            </Button>
                            {#if exchanging}
                                <Button
                                    variant="primary"
                                    disabled={actionPending || selectedIds.length === 0}
                                    title={
                                        selectedIds.length === 0
                                            ? 'Select one or more rack tiles to trade with the bag'
                                            : `Trade ${selectedIds.length} tile${selectedIds.length === 1 ? '' : 's'} with the bag and end your turn`
                                    }
                                    onclick={exchangeTiles}
                                >
                                    Confirm exchange
                                </Button>
                            {/if}
                            <Button
                                variant="ghost"
                                disabled={actionPending}
                                title="Return all drafted tiles from the board back to your rack"
                                onclick={recall}
                            >
                                Recall
                            </Button>
                            <Button
                                variant="ghost"
                                disabled={actionPending}
                                title="Deselect tiles on your rack (does not move tiles)"
                                onclick={clearSelection}
                            >
                                Clear selection
                            </Button>
                        </div>
                    </div>
                </div>
            {/snippet}
        </CollapsibleSidePanel>
    </div>
{/if}

<style>
    .game-page {
        max-width: min(100%, 56rem);
        margin: 0 auto;
        padding: clamp(0.5rem, 2vw, 1rem);
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        box-sizing: border-box;
    }

    .game-interface {
        width: 100%;
        max-width: 100%;
        height: 100dvh;
        overflow: hidden;
        background: #09090b;
    }

    .game-interface :global(.collapsible-root),
    .game-interface :global(.collapsible-layout),
    .game-interface :global(.babble-game-main) {
        width: 100%;
        max-width: 100%;
        min-width: 0;
        overflow-x: hidden;
    }

    .play-area {
        flex: 1;
        width: 100%;
        max-width: 100%;
        height: 100%;
        overflow-x: hidden;
        overflow-y: auto;
        scrollbar-gutter: stable;
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        padding: max(3rem, calc(0.5rem + env(safe-area-inset-top, 0px)))
            max(0.5rem, env(safe-area-inset-right, 0px)) max(0.5rem, env(safe-area-inset-bottom, 0px))
            max(0.5rem, env(safe-area-inset-left, 0px));
        box-sizing: border-box;
    }

    .play-content {
        width: 100%;
        max-width: 100%;
        flex: 1 1 auto;
        min-width: 0;
        min-height: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: clamp(0.35rem, 1.5vh, 0.75rem);
        box-sizing: border-box;
        --board-chrome: clamp(10rem, 28svh, 14rem);
        --board-max: min(
            100%,
            calc(100svw - 1rem - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)),
            calc(
                100svh - var(--board-chrome) - env(safe-area-inset-top, 0px) -
                    env(safe-area-inset-bottom, 0px)
            )
        );
    }

    @media (min-width: 1025px) {
        .play-area {
            align-items: stretch;
            padding: 1rem 1.5rem 1.5rem;
        }

        .play-content {
            max-width: none;
            flex: 1 1 auto;
            min-height: 0;
            align-items: center;
            align-self: stretch;
            gap: 1rem;
            /* Leave room for rack + actions; let the board use the rest of the viewport. */
            --board-chrome: clamp(8rem, 18vh, 11rem);
            /* No percentage: cyclic % against indefinite parents collapses the board.
               No rem hard-cap — wide/tall windows should grow the board. */
            --board-max: min(
                calc(
                    100svh - var(--board-chrome) - env(safe-area-inset-top, 0px) -
                        env(safe-area-inset-bottom, 0px)
                ),
                calc(100svw - 300px - 2rem)
            );
        }
    }

    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
        justify-content: center;
    }

    .rack-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 0.75rem;
        width: 100%;
        max-width: 100%;
        min-width: 0;
    }

    .turn-timer {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.1rem;
        text-align: center;
        padding: 0.35rem 0.65rem;
        border-radius: 0.375rem;
        font-size: 0.75rem;
        color: #cbd5e1;
        background: rgba(15, 23, 42, 0.45);
        border: 1px solid rgba(255, 255, 255, 0.08);
        flex-shrink: 0;
        min-height: 3.25rem;
        box-sizing: border-box;
    }

    .timer-text {
        color: #94a3b8;
        line-height: 1.1;
        white-space: nowrap;
    }

    .timer-value {
        font-size: 1.15rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: #f7fafc;
        line-height: 1.1;
    }

    .timer-value.warning,
    .turn-timer.warning .timer-value {
        color: #ffee11;
        animation: timer-glow 0.3s ease-out;
    }

    @keyframes timer-glow {
        0%,
        100% {
            text-shadow: none;
        }
        50% {
            text-shadow:
                0 0 8px #ffee11,
                0 0 12px #ffee11;
        }
    }

    .notices {
        position: absolute;
        top: max(0.5rem, env(safe-area-inset-top, 0px));
        /* Clears the fixed side-panel toggle at narrow widths. */
        left: 4rem;
        right: 4rem;
        z-index: 5;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.35rem;
        pointer-events: none;
    }

    .toast,
    .err,
    .pending {
        margin: 0;
        padding: 0.5rem 0.75rem;
        border-radius: 0.5rem;
        text-align: center;
    }

    .pending {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        background: #1e293b;
        color: #94a3b8;
        font-size: 0.875rem;
    }

    .toast {
        background: #14532d;
        color: #bbf7d0;
    }

    .err {
        background: #4c0519;
        color: #fecdd3;
        font-size: 0.875rem;
    }

    .error {
        padding: 2rem;
        color: #fb7185;
    }

    .blank-modal {
        position: fixed;
        inset: 0;
        background: #00000088;
        display: grid;
        place-items: center;
        z-index: 40;
    }

    .blank-card {
        background: #0f172a;
        border: 1px solid #22d3ee55;
        border-radius: 0.75rem;
        padding: 1rem;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        min-width: 16rem;
    }

    .blank-card input {
        font-size: 1.5rem;
        text-align: center;
        text-transform: uppercase;
        background: #020617;
        border: 1px solid #334155;
        color: #f8fafc;
        border-radius: 0.4rem;
        padding: 0.35rem;
    }

    .blank-actions {
        display: flex;
        gap: 0.5rem;
        justify-content: flex-end;
    }
</style>

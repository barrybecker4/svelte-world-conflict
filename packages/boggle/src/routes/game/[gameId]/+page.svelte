<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import {
        playPath,
        LoadingState,
        Button,
        CollapsibleSidePanel,
        ConfirmationModal,
        GameInstructionsModal,
        useNamedSeatGameRoom,
        useWaitingRoomSync
    } from 'shared-ui';
    import { TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { GAME_INSTRUCTIONS_SUBTITLE, GAME_TITLE } from '#lib/config/gameBranding.js';
    import LegalFooter from '#lib/components/shared/LegalFooter.svelte';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import type { GameRecord } from '#lib/game/types.js';
    import { getWordsForSlot } from '#lib/game/redact.js';
    import BoggleBoard from '#lib/components/BoggleBoard.svelte';
    import BoggleWaitingRoom from '#lib/components/BoggleWaitingRoom.svelte';
    import { LOBBY_HOME_PATH } from 'shared-ui';
    import { playWindows } from '#lib/config/playWindows.js';
    import WordEntry from '#lib/components/WordEntry.svelte';
    import BoggleResults from '#lib/components/BoggleResults.svelte';
    import GameInfoPanel from '#lib/components/GameInfoPanel.svelte';
    import { type BoardCell, wordFromPath } from '#lib/game/boardPath.js';
    import {
        isTextInputTarget,
        playKeyAction,
        shouldPreventPlayKeyDefault
    } from '#lib/game/playKeyboard.js';
    import { audioSystem, SOUNDS, playSoundSafe } from '#lib/client/audio/index.js';
    import { formatTimer, secsUntilPhaseEnd } from '#lib/game/timer.js';
    import {
        INITIAL_COUNTDOWN_SOUND_STATE,
        stepBoggleCountdownSound,
        type CountdownSoundState
    } from '#lib/client/countdownSound.js';
    import { stepPhaseExpiry } from '#lib/client/phaseExpiry.js';
    import {
        canSubmitWords,
        isWordEntryClosedError,
        joinBoggleGame,
        saveBogglePlayerSession
    } from '#lib/client/playerSession.js';
    import {
        createSerialAsyncQueue,
        formatWordSubmitError,
        restoreDraftAfterFailedSubmit
    } from '#lib/client/wordSubmit.js';
    import { getErrorMessage } from '#lib/errorMessage.js';
    import { formatWordRejectMessage } from '#lib/game/formatWordRejectMessage.js';

    const storage = createClientStorage({ prefix: 'boggle_' });
    const enqueueWordSubmit = createSerialAsyncQueue();

    let wsConnected = $state(false);
    let tick = $state(0);
    let wordError = $state<string | null>(null);
    let wordDraft = $state('');
    let boardPath = $state<BoardCell[]>([]);
    let starting = $state(false);
    let rematchBusy = $state(false);
    let rematchError = $state<string | null>(null);
    let rematchArriveSentForGameId = $state<string | null>(null);
    let loadedGameId: string | null = null;

    let tickId: ReturnType<typeof setInterval> | null = null;
    let countdownSoundState: CountdownSoundState = INITIAL_COUNTDOWN_SOUND_STATE;
    let phaseExpiryFlags = { timerExpiredScheduled: false, resultsExpiredScheduled: false };
    let showQuitConfirm = $state(false);
    let showInstructionsModal = $state(false);
    let sidePanelOpen = $state(false);

    const gameId = $derived(page.params.gameId as string);

    const room = useNamedSeatGameRoom<GameRecord>({
        gameId: () => gameId,
        // A remembered name prefills the form, but only a room record can resume a seat.
        storage: { ...storage, loadPlayerName: () => null },
        fetchGame: slot => new GameApiClient(gameId).getGameState(slot ?? 0),
        joinGame: (id, name) => joinBoggleGame(storage, id, name).then(r => ({ player: r.player })),
        persistSlotOnNameMatch: true,
        getErrorMessage,
        onAfterLoad: ({ uiPhase, previousUiPhase }) => {
            if (previousUiPhase === 'waiting' && uiPhase === 'playing') {
                playSoundSafe(audioSystem, SOUNDS.GAME_STARTED);
            }
        }
    });

    const isHost = $derived(
        room.game != null && room.mySlotIndex !== null && room.mySlotIndex === room.game.hostSlotIndex
    );
    const joinedCount = $derived(room.game?.players.filter(p => p.name).length ?? 0);
    const bogglePhase = $derived(room.game?.boggle.phase);
    const myWords = $derived(
        room.game && room.mySlotIndex !== null ? getWordsForSlot(room.game, room.mySlotIndex) : []
    );
    const canEnterWords = $derived(
        room.game && room.mySlotIndex !== null ? canSubmitWords(room.game, room.mySlotIndex) : false
    );
    const playingTimerText = $derived.by(() => {
        tick;
        if (!room.game || room.game.boggle.phase !== 'PLAYING') return null;
        return formatTimer(secsUntilPhaseEnd(room.game.boggle.phaseEndsAt));
    });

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
        onConnectionChange: connected => {
            wsConnected = connected;
        }
    });

    async function handleHostStart() {
        if (!isHost || room.mySlotIndex === null) return;
        starting = true;
        try {
            const api = new GameApiClient(gameId);
            await api.start(room.mySlotIndex);
            await room.loadGame({ silent: true });
        } catch (e) {
            room.error = getErrorMessage(e) || 'Failed to start';
        } finally {
            starting = false;
        }
    }

    function resetClientPlayState() {
        rematchBusy = false;
        rematchError = null;
        rematchArriveSentForGameId = null;
        wordError = null;
        wordDraft = '';
        boardPath = [];
        starting = false;
        showQuitConfirm = false;
        countdownSoundState = INITIAL_COUNTDOWN_SOUND_STATE;
        phaseExpiryFlags = { timerExpiredScheduled: false, resultsExpiredScheduled: false };
    }

    /** Same-route navigations (/game/a → /game/b) reuse this page; force a fresh load. */
    async function enterRematchGame(rematchId: string) {
        const seat =
            room.mySlotIndex !== null
                ? room.game?.players.find(p => p.slotIndex === room.mySlotIndex)
                : undefined;
        const named =
            seat?.name.trim()
                ? seat
                : room.game?.players.find(
                      p =>
                          p.name.trim() &&
                          p.name.trim() === (room.myPlayerName ?? storage.loadPlayerName() ?? '').trim()
                  );
        if (named?.name.trim()) {
            saveBogglePlayerSession(storage, rematchId, {
                slotIndex: named.slotIndex,
                name: named.name
            });
        }

        rematchError = null;
        await goto(playPath(rematchId));
        loadedGameId = rematchId;
        resetClientPlayState();
        await room.loadGame();
    }

    async function handleRematch() {
        if (!room.game || room.mySlotIndex === null || rematchBusy) return;
        rematchBusy = true;
        rematchError = null;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.rematch(room.mySlotIndex);
            // Keep rematchGameId on the completed record for other clients' Join rematch UI.
            room.game = { ...room.game, rematchGameId: result.rematchGameId };
            await enterRematchGame(result.rematchGameId);
        } catch (e) {
            rematchError = getErrorMessage(e) || 'Failed to start rematch';
        } finally {
            rematchBusy = false;
        }
    }

    async function handleJoinRematch() {
        if (!room.game || room.mySlotIndex === null || rematchBusy) {
            if (!room.game?.rematchGameId) rematchError = 'Rematch is not ready yet';
            return;
        }
        if (!room.game.rematchGameId) {
            rematchError = 'Rematch is not ready yet';
            return;
        }
        rematchBusy = true;
        rematchError = null;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.rematch(room.mySlotIndex);
            room.game = { ...room.game, rematchGameId: result.rematchGameId };
            await enterRematchGame(result.rematchGameId);
        } catch (e) {
            rematchError = getErrorMessage(e) || 'Failed to join rematch';
        } finally {
            rematchBusy = false;
        }
    }

    async function announceRematchArrival(slot: number) {
        try {
            const api = new GameApiClient(gameId);
            const result = await api.arrive(slot);
            if (result.game) {
                room.game = result.game;
                if (result.game.status === 'ACTIVE' || result.started) {
                    room.uiPhase = 'playing';
                    playSoundSafe(audioSystem, SOUNDS.GAME_STARTED);
                }
            }
        } catch {
            rematchArriveSentForGameId = null;
            await room.loadGame({ silent: true });
        }
    }

    async function handleAddWord(word: string): Promise<boolean> {
        if (room.mySlotIndex === null || !room.game) return false;
        return enqueueWordSubmit(async () => {
            wordError = null;
            boardPath = [];
            try {
                const api = new GameApiClient(gameId);
                const result = await api.addWord({
                    playerSlotIndex: room.mySlotIndex!,
                    word
                });
                if (!result.ok) {
                    // Validation rejections use #591 copy; OCC/network errors use #592 below.
                    wordError = formatWordRejectMessage(word, result.reason ?? 'Invalid word');
                    wordDraft = restoreDraftAfterFailedSubmit(wordDraft, word);
                    return false;
                }
                if (result.game) room.game = result.game;
                return true;
            } catch (e) {
                const msg = getErrorMessage(e) || 'Failed to add word';
                if (isWordEntryClosedError(msg)) {
                    wordError = null;
                } else {
                    wordError = formatWordSubmitError(word, msg);
                    wordDraft = restoreDraftAfterFailedSubmit(wordDraft, word);
                }
                await room.loadGame({ silent: true });
                return false;
            }
        });
    }

    function handleBoardPathChange(path: BoardCell[]) {
        if (!room.game) return;
        boardPath = path;
        wordDraft = wordFromPath(room.game.boggle.grid, path);
    }

    function handleBoardPathComplete(path: BoardCell[]) {
        handleBoardPathChange(path);
        submitWordDraft();
    }

    function handleWordDraftInput() {
        boardPath = [];
    }

    function submitWordDraft() {
        const word = wordDraft.trim();
        if (!word || !canEnterWords) return;
        wordDraft = '';
        void handleAddWord(word).then(ok => {
            if (!ok) {
                wordDraft = restoreDraftAfterFailedSubmit(wordDraft, word);
            }
        });
    }

    function popBoardPathLetter() {
        if (boardPath.length === 0) return;
        handleBoardPathChange(boardPath.slice(0, -1));
    }

    function handlePlayKeydown(e: KeyboardEvent) {
        if (!canEnterWords) return;
        const isTextInputFocused = isTextInputTarget(e.target);
        const hasDraft = wordDraft.trim().length > 0;
        const hasPath = boardPath.length > 0;

        if (shouldPreventPlayKeyDefault(e.key, { isTextInputFocused, hasPath })) {
            e.preventDefault();
        }

        const action = playKeyAction(e.key, { isTextInputFocused, hasDraft, hasPath });
        if (action === 'submit') submitWordDraft();
        else if (action === 'popLetter') popBoardPathLetter();
    }

    $effect(() => {
        if (typeof window === 'undefined') return;
        if (!canEnterWords) return;
        window.addEventListener('keydown', handlePlayKeydown, true);
        return () => window.removeEventListener('keydown', handlePlayKeydown, true);
    });

    $effect(() => {
        if (typeof window === 'undefined') return;
        const currentTick = tick;
        const g = room.game;
        if (!g) return;

        const { state, action } = stepBoggleCountdownSound(countdownSoundState, {
            currentTick,
            game: g,
            uiPhase: room.uiPhase
        });
        countdownSoundState = state;
        if (action === 'tick') playSoundSafe(audioSystem, SOUNDS.COUNTDOWN_TICK);
        if (action === 'timeUp') playSoundSafe(audioSystem, SOUNDS.TIME_UP);
    });

    $effect(() => {
        if (typeof window === 'undefined') return;
        tick;
        const g = room.game;
        const next = stepPhaseExpiry(g, phaseExpiryFlags);
        phaseExpiryFlags = next;
        if (next.shouldReload) {
            room.loadGame({ silent: true }).catch(() => {});
        }
    });

    $effect(() => {
        const g = room.game;
        const slot = room.mySlotIndex;
        if (!g || room.uiPhase !== 'waiting' || slot === null) return;
        if (g.status !== 'PENDING') return;
        // Rematch lobbies track arrival so the table starts when everyone is present.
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
        void room.loadGame();
    });

    onMount(() => {
        tickId = setInterval(() => tick++, 1000);
    });

    onDestroy(() => {
        if (tickId) clearInterval(tickId);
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

{#if showQuitConfirm}
    <ConfirmationModal
        isOpen={showQuitConfirm}
        title="Leave game?"
        message="Return to the home page?"
        confirmText="Leave"
        onconfirm={() => goto('/')}
        oncancel={() => (showQuitConfirm = false)}
    />
{/if}

{#if (room.uiPhase === 'playing' || room.uiPhase === 'completed') && room.game}
    {@const g = room.game}
    {@const isGameOver = room.uiPhase === 'completed' || bogglePhase === 'RESULTS'}
    <div class="game-interface" data-testid="game-interface">
        <CollapsibleSidePanel bind:open={sidePanelOpen} mainClass="boggle-game-main">
            {#snippet panel()}
                <GameInfoPanel
                    game={g}
                    players={g.players}
                    mySlotIndex={room.mySlotIndex}
                    {tick}
                    isConnected={wsConnected}
                    {isGameOver}
                    rematchBusy={rematchBusy}
                    rematchError={rematchError}
                    onRematch={handleRematch}
                    onJoinRematch={g.rematchGameId ? handleJoinRematch : undefined}
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructionsModal = true;
                    }}
                    onResign={() => {
                        sidePanelOpen = false;
                        showQuitConfirm = true;
                    }}
                    onLeave={() => goto('/')}
                />
            {/snippet}
            {#snippet main()}
                <div class="play-area">
                    <div class="play-content" class:game-over={isGameOver}>
                        {#if g.boggle.grid.length > 0 || (bogglePhase === 'PLAYING' && room.mySlotIndex !== null && secsUntilPhaseEnd(g.boggle.phaseEndsAt) > 0)}
                            <div class="play-panel">
                                {#if playingTimerText && !sidePanelOpen}
                                    <div class="board-timer-row">
                                        <div class="main-timer" data-testid="main-game-timer" aria-live="polite" aria-atomic="true">
                                            <span class="main-timer-label">Time</span>
                                            <span class="main-timer-value">{playingTimerText}</span>
                                        </div>
                                    </div>
                                {/if}
                                {#if g.boggle.grid.length > 0}
                                    <BoggleBoard
                                        grid={g.boggle.grid}
                                        interactive={bogglePhase === 'PLAYING' && room.mySlotIndex !== null}
                                        disabled={!canEnterWords}
                                        selectedPath={boardPath}
                                        onpathchange={handleBoardPathChange}
                                        onpathcomplete={handleBoardPathComplete}
                                    />
                                {/if}

                                {#if bogglePhase === 'PLAYING' && room.mySlotIndex !== null && secsUntilPhaseEnd(g.boggle.phaseEndsAt) > 0}
                                    <WordEntry
                                        words={myWords}
                                        bind:draft={wordDraft}
                                        disabled={!canEnterWords}
                                        lastError={wordError}
                                        onsubmit={handleAddWord}
                                        ondraftinput={handleWordDraftInput}
                                    />
                                {/if}
                            </div>
                        {/if}

                        {#if isGameOver}
                            <BoggleResults
                                game={g}
                                players={g.players}
                                {rematchBusy}
                                {rematchError}
                                onRematch={handleRematch}
                                onJoinRematch={g.rematchGameId ? handleJoinRematch : undefined}
                            />
                        {/if}
                    </div>
                </div>
            {/snippet}
        </CollapsibleSidePanel>
    </div>
{:else}
    <div class="game-page">
        {#if room.uiPhase === 'loading'}
            <LoadingState loading={true} loadingText="Loading game..." />
        {:else if room.uiPhase === 'error'}
            <div class="error-panel">
                <p>{room.error}</p>
                <Button variant="primary" onclick={() => goto('/')}>Home</Button>
            </div>
        {:else if room.uiPhase === 'waiting' && room.game}
            <BoggleWaitingRoom
                {gameId}
                initialGame={room.game}
                onGameStarted={() => void room.loadGame({ silent: true })}
                onGameLeft={() => void goto(LOBBY_HOME_PATH)}
            />
        {/if}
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
    .game-interface :global(.boggle-game-main) {
        width: 100%;
        max-width: 100%;
        min-width: 0;
        overflow-x: hidden;
    }

    .main-timer,
    .board-timer-row {
        display: none;
    }

    @media (max-width: 1024px) {
        .board-timer-row {
            display: flex;
            justify-content: flex-end;
            flex-shrink: 0;
            align-self: center;
            width: 100%;
            max-width: min(100%, var(--board-max, 100%));
        }

        .main-timer {
            display: flex;
            align-items: center;
            gap: 0.35rem;
            padding: 0.4rem 0.65rem;
            border-radius: 999px;
            background: rgba(24, 24, 27, 0.92);
            border: 1px solid #3f3f46;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
        }

        .main-timer-label {
            font-size: 0.65rem;
            color: #9ca3af;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }

        .main-timer-value {
            font-size: 1rem;
            font-weight: 700;
            font-variant-numeric: tabular-nums;
            color: var(--game-accent-primary, #34d399);
            font-family: ui-monospace, monospace;
        }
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
        padding: max(3rem, calc(0.5rem + env(safe-area-inset-top, 0px))) max(0.5rem, env(safe-area-inset-right, 0px))
            max(0.5rem, env(safe-area-inset-bottom, 0px)) max(0.5rem, env(safe-area-inset-left, 0px));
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
        font-size: 1.0625rem;
        box-sizing: border-box;
        --board-chrome: clamp(7.5rem, 20svh, 11rem);
        /* Definite lengths only — `100%` inside --board-max is cyclic against flex
           min-content sizing and can drop the width cap on some mobile engines,
           leaving only the svh term (square board wider than the phone). */
        --board-max: min(
            calc(100svw - 1rem - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)),
            calc(100svh - var(--board-chrome) - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))
        );
    }

    .play-panel {
        width: 100%;
        max-width: min(100%, var(--board-max));
        min-width: 0;
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 0.75rem;
        flex-shrink: 0;
        box-sizing: border-box;
    }

    .play-panel :global([data-testid='boggle-board']) {
        flex-shrink: 1;
        min-width: 0;
        align-self: center;
    }

    .play-panel :global(.word-panel),
    .play-panel :global(.word-entry),
    .play-panel :global(.word-list),
    .play-panel :global(.error) {
        width: 100%;
        box-sizing: border-box;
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
            /* Reserve room under the board for word entry + My words on laptop heights
               (e.g. 1280×800). Do not use bare svh — that filled the viewport. */
            --board-chrome: clamp(13rem, 34vh, 18rem);
            --board-max: min(calc(100svh - var(--board-chrome)), 30rem);
        }

        .play-content.game-over {
            /* Leave Final scores (header + first standing) above the fold. */
            --board-chrome: clamp(18rem, 46vh, 26rem);
            --board-max: min(calc(100svh - var(--board-chrome)), 20rem);
        }

        .play-panel {
            width: 100%;
            /* Match the board so the word entry stays aligned as the board scales up. */
            max-width: var(--board-max);
            margin-inline: auto;
        }

        .play-panel :global([data-testid='boggle-board']) {
            margin-inline: auto;
        }

        .play-content.game-over :global([data-testid='boggle-results']) {
            width: min(100%, 40rem);
            margin-top: 0.25rem;
        }
    }

    /* Wide + short windows only: board beside word entry */
    @media (min-width: 1025px) and (min-aspect-ratio: 2/1) {
        .play-content {
            align-items: stretch;
            --board-chrome: clamp(4rem, 12vh, 7rem);
            /* Definite length only — `auto` + `min(..., 100%)` collapses via cyclic %. */
            --board-max: min(calc(100svh - var(--board-chrome)), 32rem);
        }

        .play-content.game-over {
            --board-chrome: clamp(6rem, 18vh, 10rem);
            --board-max: min(calc(100svh - var(--board-chrome)), 22rem);
        }

        .play-panel {
            display: grid;
            grid-template-columns: minmax(0, var(--board-max)) minmax(0, 1fr);
            gap: clamp(1.5rem, 3vw, 3rem);
            align-items: start;
            max-width: 104rem;
            flex: 1;
        }

        .play-panel :global([data-testid='boggle-board']) {
            justify-self: stretch;
            width: 100%;
            max-width: none;
            flex-shrink: 0;
            margin-inline: 0;
        }

        .play-panel :global(.word-panel),
        .play-panel :global(.word-entry),
        .play-panel :global(.word-list),
        .play-panel :global(.error) {
            min-width: 0;
        }

        .play-panel :global(.word-list) {
            max-height: calc(100vh - 14rem);
            overflow-y: auto;
        }
    }

    @media (max-height: 32rem) {
        .play-content {
            --board-chrome: clamp(6.5rem, 24svh, 8rem);
            gap: 0.35rem;
        }
    }

    .error-panel {
        color: #f87171;
        text-align: center;
    }
</style>

<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import {
        LoadingState,
        Button,
        GameInfoHeader,
        CollapsibleSidePanel,
        NameInput,
        PlayerSlotCard,
        WaitingRoomStatusMessage,
        ConfirmationModal,
        GameInstructionsModal,
        useWaitingRoomSync
    } from 'shared-ui';
    import { TUTORIAL_CARDS } from '$lib/tutorialContent';
    import { VERSION } from '$lib/version';
    import { GAME_INSTRUCTIONS_SUBTITLE, GAME_TITLE } from '$lib/config/gameBranding';
    import LegalFooter from '$lib/components/shared/LegalFooter.svelte';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import type { GameRecord } from '$lib/game/types';
    import { getWordsForSlot } from '$lib/game/redact';
    import BoggleBoard from '$lib/components/BoggleBoard.svelte';
    import WordEntry from '$lib/components/WordEntry.svelte';
    import BoggleResults from '$lib/components/BoggleResults.svelte';
    import GameInfoPanel from '$lib/components/GameInfoPanel.svelte';
    import { type BoardCell, wordFromPath } from '$lib/game/boardPath';
    import { audioSystem, SOUNDS, playSoundSafe } from '$lib/client/audio';
    import { resolveBoardSize } from '$lib/game/constants';
    import { formatTimer, secsUntilPhaseEnd } from '$lib/game/timer';
    import { getWaitingRoomSlotInfo } from '$lib/client/waitingRoomSlotInfo';
    import { resolveGameLoad, type GameUiPhase } from '$lib/client/resolveGameLoad';
    import {
        INITIAL_COUNTDOWN_SOUND_STATE,
        stepBoggleCountdownSound,
        type CountdownSoundState
    } from '$lib/client/countdownSound';
    import { stepPhaseExpiry } from '$lib/client/phaseExpiry';
    import { findPlayerSlotByName } from 'multiplayer-framework/shared';
    import {
        canSubmitWords,
        isWordEntryClosedError,
        joinBoggleGame,
        saveBogglePlayerSession
    } from '$lib/client/playerSession';
    import { getErrorMessage } from '$lib/errorMessage';

    const storage = createClientStorage({ prefix: 'boggle_' });

    type Phase = GameUiPhase;

    let uiPhase = $state<Phase>('loading');
    let game = $state<GameRecord | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let myPlayerName = $state<string | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let tick = $state(0);
    let wordError = $state<string | null>(null);
    let wordDraft = $state('');
    let boardPath = $state<BoardCell[]>([]);
    let starting = $state(false);

    let tickId: ReturnType<typeof setInterval> | null = null;
    let countdownSoundState: CountdownSoundState = INITIAL_COUNTDOWN_SOUND_STATE;
    let phaseExpiryFlags = { timerExpiredScheduled: false, resultsExpiredScheduled: false };
    let showQuitConfirm = $state(false);
    let showInstructionsModal = $state(false);
    let sidePanelOpen = $state(false);
    let joining = $state(false);
    let joinError = $state<string | null>(null);

    const gameId = $derived($page.params.gameId as string);
    const isHost = $derived(game != null && mySlotIndex !== null && mySlotIndex === game.hostSlotIndex);
    const joinedCount = $derived(game?.players.filter(p => p.name).length ?? 0);
    const bogglePhase = $derived(game?.boggle.phase);
    const myWords = $derived(game && mySlotIndex !== null ? getWordsForSlot(game, mySlotIndex) : []);
    const canEnterWords = $derived(game && mySlotIndex !== null ? canSubmitWords(game, mySlotIndex) : false);
    const playingTimerText = $derived.by(() => {
        tick;
        if (!game || game.boggle.phase !== 'PLAYING') return null;
        return formatTimer(secsUntilPhaseEnd(game.boggle.phaseEndsAt));
    });

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        if (uiPhase === 'waiting') return 'waiting';
        if (uiPhase === 'playing') return 'playing';
        return 'none';
    }

    useWaitingRoomSync({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (mySlotIndex !== null ? String(mySlotIndex) : undefined),
        enabled: () => uiPhase === 'waiting' || uiPhase === 'playing',
        pollMode: syncPollMode,
        fetchState: () => loadGame({ silent: true }),
        onConnectionChange: connected => {
            wsConnected = connected;
        }
    });

    async function handleJoinFromDeepLink(name: string) {
        storage.savePlayerName(name);
        joining = true;
        joinError = null;
        try {
            const result = await joinBoggleGame(storage, gameId, name.trim());
            mySlotIndex = result.player.slotIndex;
            myPlayerName = result.player.name;
            await loadGame({ silent: true });
        } catch (e) {
            joinError = getErrorMessage(e) || 'Failed to join';
        } finally {
            joining = false;
        }
    }

    async function loadGame(opts?: { silent?: boolean }) {
        const silent = opts?.silent === true;
        if (!silent) {
            uiPhase = 'loading';
            error = null;
        }
        try {
            const creator = storage.loadGameCreator(gameId);
            const playerName = creator?.playerName ?? storage.loadPlayerName();
            myPlayerName = playerName;
            let slot = creator?.playerSlotIndex ?? null;
            const api = new GameApiClient(gameId);
            const data = await api.getGameState(slot ?? 0);
            const resolved = resolveGameLoad({
                data,
                slotIndex: slot,
                currentUiPhase: uiPhase,
                silent
            });

            if (resolved.kind === 'skip') return;
            if (resolved.kind === 'error') {
                error = resolved.message;
                uiPhase = 'error';
                return;
            }

            if (resolved.game.status === 'PENDING' && playerName) {
                const slotByName = findPlayerSlotByName(resolved.game.players, playerName);
                if (slotByName !== null) {
                    slot = slotByName;
                    if (creator?.playerSlotIndex !== slotByName) {
                        saveBogglePlayerSession(storage, gameId, {
                            slotIndex: slotByName,
                            name: playerName
                        });
                    }
                }
            }

            const wasWaiting = uiPhase === 'waiting';
            game = resolved.game;
            mySlotIndex = slot;
            uiPhase = resolved.uiPhase;
            if (wasWaiting && resolved.uiPhase === 'playing') {
                playSoundSafe(audioSystem, SOUNDS.GAME_STARTED);
            }
        } catch (e) {
            if (!silent) {
                error = getErrorMessage(e) || 'Failed to load game';
                uiPhase = 'error';
            }
        }
    }

    async function handleHostStart() {
        if (!isHost || mySlotIndex === null) return;
        starting = true;
        try {
            const api = new GameApiClient(gameId);
            await api.start(mySlotIndex);
            await loadGame({ silent: true });
        } catch (e) {
            error = getErrorMessage(e) || 'Failed to start';
        } finally {
            starting = false;
        }
    }

    async function handleAddWord(word: string) {
        if (mySlotIndex === null || !game) return;
        wordError = null;
        boardPath = [];
        try {
            const api = new GameApiClient(gameId);
            const result = await api.addWord({
                playerSlotIndex: mySlotIndex,
                word
            });
            if (!result.ok) {
                wordError = result.reason ?? 'Invalid word';
                return;
            }
            if (result.game) game = result.game;
        } catch (e) {
            const msg = getErrorMessage(e) || 'Failed to add word';
            wordError = isWordEntryClosedError(msg) ? null : msg;
            await loadGame({ silent: true });
        }
    }

    function handleBoardPathChange(path: BoardCell[]) {
        if (!game) return;
        boardPath = path;
        wordDraft = wordFromPath(game.boggle.grid, path);
    }

    function handleWordDraftInput() {
        boardPath = [];
    }

    $effect(() => {
        if (typeof window === 'undefined') return;
        const currentTick = tick;
        const g = game;
        if (!g) return;

        const { state, action } = stepBoggleCountdownSound(countdownSoundState, {
            currentTick,
            game: g,
            uiPhase
        });
        countdownSoundState = state;
        if (action === 'tick') playSoundSafe(audioSystem, SOUNDS.COUNTDOWN_TICK);
        if (action === 'timeUp') playSoundSafe(audioSystem, SOUNDS.TIME_UP);
    });

    $effect(() => {
        if (typeof window === 'undefined') return;
        tick;
        const g = game;
        const next = stepPhaseExpiry(g, phaseExpiryFlags);
        phaseExpiryFlags = next;
        if (next.shouldReload) {
            loadGame({ silent: true }).catch(() => {});
        }
    });

    onMount(() => {
        loadGame();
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

{#if (uiPhase === 'playing' || uiPhase === 'completed') && game}
    {@const g = game}
    {@const isGameOver = uiPhase === 'completed' || bogglePhase === 'RESULTS'}
    <div class="game-interface" data-testid="game-interface">
        <CollapsibleSidePanel bind:open={sidePanelOpen} mainClass="boggle-game-main">
            {#snippet panel()}
                <GameInfoPanel
                    game={g}
                    players={g.players}
                    {mySlotIndex}
                    {tick}
                    isConnected={wsConnected}
                    {isGameOver}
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
                    <div class="play-content">
                        {#if g.boggle.grid.length > 0 || (bogglePhase === 'PLAYING' && mySlotIndex !== null && secsUntilPhaseEnd(g.boggle.phaseEndsAt) > 0)}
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
                                        interactive={bogglePhase === 'PLAYING' && mySlotIndex !== null}
                                        disabled={!canEnterWords}
                                        selectedPath={boardPath}
                                        onpathchange={handleBoardPathChange}
                                    />
                                {/if}

                                {#if bogglePhase === 'PLAYING' && mySlotIndex !== null && secsUntilPhaseEnd(g.boggle.phaseEndsAt) > 0}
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
                            <BoggleResults game={g} players={g.players} />
                        {/if}
                    </div>
                </div>
            {/snippet}
        </CollapsibleSidePanel>
    </div>
{:else}
    <div class="game-page">
        {#if uiPhase === 'loading'}
            <LoadingState loading={true} loadingText="Loading game..." />
        {:else if uiPhase === 'error'}
            <div class="error-panel">
                <p>{error}</p>
                <Button variant="primary" onclick={() => goto('/')}>Home</Button>
            </div>
        {:else if uiPhase === 'waiting' && game}
            <div data-testid="waiting-room">
                <GameInfoHeader
                    gameId={game.gameId}
                    playerCount={joinedCount}
                    maxPlayers={game.maxPlayers}
                    isConnected={wsConnected}
                />
                <WaitingRoomStatusMessage
                    openSlotsCount={game.maxPlayers - joinedCount}
                    gameId={game.gameId}
                    waitingText="The host can start early, or the game auto-starts when every seat is filled."
                />
                <p class="game-settings" data-testid="waiting-room-settings">
                    {resolveBoardSize(game.boggle.boardSize)}×{resolveBoardSize(game.boggle.boardSize)} board · {Math.round(
                        game.boggle.roundDurationMs / 60_000
                    )} min round
                </p>
                {#if mySlotIndex === null && joinedCount < game.maxPlayers}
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
                    {#each Array.from({ length: game.maxPlayers }, (_, i) => i) as slotIndex (slotIndex)}
                        <PlayerSlotCard
                            {slotIndex}
                            slotInfo={getWaitingRoomSlotInfo(game, slotIndex, mySlotIndex, myPlayerName)}
                        />
                    {/each}
                </div>
                {#if isHost}
                    <div class="host-actions">
                        <Button variant="primary" onclick={handleHostStart} disabled={starting || joinedCount < 1}>
                            {starting ? 'Starting…' : 'Start game'}
                        </Button>
                    </div>
                {/if}
                <div class="footer-actions">
                    <Button variant="ghost" onclick={() => (showInstructionsModal = true)}>Help</Button>
                    <Button variant="ghost" onclick={() => (showQuitConfirm = true)}>Quit</Button>
                </div>
            </div>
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

    .game-settings {
        margin: 0;
        font-size: 0.875rem;
        color: #a1a1aa;
        text-align: center;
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
            width: var(--board-max, 100%);
            max-width: min(
                var(--board-max, 100%),
                calc(100svw - 1rem - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px))
            );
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
        --board-max: min(
            100%,
            calc(100svw - 1rem - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)),
            calc(100svh - var(--board-chrome) - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))
        );
    }

    .play-panel {
        width: 100%;
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 0.75rem;
        flex-shrink: 0;
    }

    .play-panel :global([data-testid='boggle-board']) {
        flex-shrink: 0;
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
            --board-chrome: clamp(5rem, 14vh, 8rem);
            --board-max: min(82svh, 56rem, 100%);
        }

        .play-panel {
            width: 100%;
            max-width: min(56rem, 100%);
            margin-inline: auto;
        }

        .play-panel :global([data-testid='boggle-board']) {
            margin-inline: auto;
        }
    }

    /* Wide + short windows only: board beside word entry */
    @media (min-width: 1025px) and (min-aspect-ratio: 2/1) {
        .play-content {
            align-items: stretch;
            --board-chrome: clamp(4rem, 10vh, 6rem);
            --board-max: min(85svh, 56rem, 100%);
        }

        .play-panel {
            display: grid;
            grid-template-columns: auto minmax(0, 1fr);
            gap: clamp(1.5rem, 3vw, 3rem);
            align-items: start;
            max-width: 80rem;
            flex: 1;
        }

        .play-panel :global([data-testid='boggle-board']) {
            justify-self: center;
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

    .slots {
        display: grid;
        gap: 0.5rem;
        margin: 1rem 0;
    }

    .host-actions {
        display: flex;
        justify-content: center;
        margin: 1rem 0;
    }

    .footer-actions {
        display: flex;
        gap: 0.5rem;
        justify-content: center;
        margin-top: auto;
        padding-top: 1rem;
    }

    .error-panel {
        color: #f87171;
        text-align: center;
    }
</style>

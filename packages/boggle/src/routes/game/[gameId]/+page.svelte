<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import {
        LoadingState,
        Button,
        GameInfoHeader,
        IconButton,
        NameInput,
        PlayerSlotCard,
        WaitingRoomStatusMessage,
        ConfirmationModal,
        GameInstructionsModal
    } from 'shared-ui';
    import { TUTORIAL_CARDS } from '$lib/tutorialContent';
    import { VERSION } from '$lib/version';
    import { GAME_INSTRUCTIONS_SUBTITLE, GAME_TITLE } from '$lib/config/gameBranding';
    import LegalFooter from '$lib/components/shared/LegalFooter.svelte';
    import { WebSocketClient } from 'multiplayer-framework/client';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import type { GameRecord } from '$lib/game/types';
    import { getWordsForSlot } from '$lib/game/redact';
    import BoggleBoard from '$lib/components/BoggleBoard.svelte';
    import WordEntry from '$lib/components/WordEntry.svelte';
    import BoggleResults from '$lib/components/BoggleResults.svelte';
    import GameInfoPanel from '$lib/components/GameInfoPanel.svelte';
    import { audioSystem, SOUNDS, playSoundSafe } from '$lib/client/audio';
    import { COUNTDOWN_WARNING_SECONDS, resolveBoardSize } from '$lib/game/constants';

    const storage = createClientStorage({ prefix: 'boggle_' });
    const WAITING_POLL_MS = 2000;
    const PLAY_POLL_MS = 2500;

    type Phase = 'loading' | 'waiting' | 'playing' | 'completed' | 'error';

    let uiPhase = $state<Phase>('loading');
    let game = $state<GameRecord | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let tick = $state(0);
    let wordError = $state<string | null>(null);
    let starting = $state(false);

    let wsClient: WebSocketClient<GameRecord> | null = null;
    let waitingPollId: ReturnType<typeof setInterval> | null = null;
    let playingPollId: ReturnType<typeof setInterval> | null = null;
    let tickId: ReturnType<typeof setInterval> | null = null;
    let countdownSoundSessionKey = '';
    let countdownSoundLastTick = -1;
    let countdownSoundPrevSecs: number | null = null;
    let timerExpiredPollScheduled = false;
    let resultsExpiredPollScheduled = false;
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
    const canEnterWords = $derived(
        game?.status === 'ACTIVE' && bogglePhase === 'PLAYING' && secsLeft() > 0 && mySlotIndex !== null
    );

    function secsLeft(): number {
        if (!game?.boggle.phaseEndsAt) return 0;
        return Math.max(0, Math.ceil((game.boggle.phaseEndsAt - Date.now()) / 1000));
    }

    function formatTimer(secs: number): string {
        const m = Math.floor(secs / 60);
        const s = secs % 60;
        return `${m}:${String(s).padStart(2, '0')}`;
    }

    function getSlotInfo(slotIndex: number) {
        if (!game) return { type: 'disabled' as const, name: '', canJoin: false, color: '#6b7280' };
        const p = game.players.find(x => x.slotIndex === slotIndex);
        if (!p?.name) {
            return {
                type: 'open' as const,
                name: 'Empty',
                canJoin: false,
                color: '#10b981',
                isCurrentPlayer: false
            };
        }
        return {
            type: slotIndex === 0 ? ('creator' as const) : ('taken' as const),
            name: p.name,
            canJoin: false,
            color: p.color,
            isCurrentPlayer: mySlotIndex === slotIndex
        };
    }

    async function handleJoinFromDeepLink(name: string) {
        storage.savePlayerName(name);
        joining = true;
        joinError = null;
        try {
            const result = await GameApiClient.joinGame(gameId, name.trim());
            storage.saveGameCreator(gameId, {
                playerId: String(result.player.slotIndex),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name
            });
            mySlotIndex = result.player.slotIndex;
            await loadGame({ silent: true });
        } catch (e) {
            joinError = e instanceof Error ? e.message : 'Failed to join';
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
            const slot = creator?.playerSlotIndex;
            const api = new GameApiClient(gameId);
            const data = await api.getGameState(slot ?? 0);

            if (data.status === 'PENDING') {
                if (silent && (uiPhase === 'playing' || uiPhase === 'completed')) {
                    return;
                }
                game = data;
                mySlotIndex = slot ?? null;
                uiPhase = 'waiting';
                connectWebSocket();
                startWaitingPoll();
                return;
            }
            if (data.status === 'ACTIVE') {
                stopWaitingPoll();
                game = data;
                mySlotIndex = slot ?? null;
                uiPhase = 'playing';
                connectWebSocket();
                startPlayingPoll();
                return;
            }
            if (data.status === 'COMPLETED') {
                stopWaitingPoll();
                stopPlayingPoll();
                game = data;
                mySlotIndex = slot ?? null;
                uiPhase = 'completed';
                return;
            }
            if (!silent) {
                error = `Unexpected status: ${data.status}`;
                uiPhase = 'error';
            }
        } catch (e) {
            if (!silent) {
                error = e instanceof Error ? e.message : 'Failed to load game';
                uiPhase = 'error';
            }
        }
    }

    function connectWebSocket() {
        if (typeof window === 'undefined' || wsClient) return;
        wsClient = new WebSocketClient<GameRecord>(WEBSOCKET_CONFIG);
        wsClient.onConnectionChange(c => (wsConnected = c));
        wsClient.onGameUpdate(() => {
            loadGame({ silent: true }).catch(() => {});
        });
        wsClient.onGameStarted(() => {
            loadGame({ silent: true }).catch(() => {});
        });
        wsClient.connect(gameId);
    }

    function startWaitingPoll() {
        stopWaitingPoll();
        waitingPollId = setInterval(() => loadGame({ silent: true }).catch(() => {}), WAITING_POLL_MS);
    }

    function stopWaitingPoll() {
        if (waitingPollId) clearInterval(waitingPollId);
        waitingPollId = null;
    }

    function startPlayingPoll() {
        stopPlayingPoll();
        playingPollId = setInterval(() => loadGame({ silent: true }).catch(() => {}), PLAY_POLL_MS);
    }

    function stopPlayingPoll() {
        if (playingPollId) clearInterval(playingPollId);
        playingPollId = null;
    }

    async function handleHostStart() {
        if (!isHost || mySlotIndex === null) return;
        starting = true;
        try {
            const api = new GameApiClient(gameId);
            await api.start(mySlotIndex);
            await loadGame({ silent: true });
        } catch (e) {
            error = e instanceof Error ? e.message : 'Failed to start';
        } finally {
            starting = false;
        }
    }

    async function handleAddWord(word: string) {
        if (mySlotIndex === null || !game) return;
        wordError = null;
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
            const msg = e instanceof Error ? e.message : 'Failed to add word';
            const phaseEndErrors = new Set(['Game not found', 'Time is up', 'Word entry is closed']);
            if (phaseEndErrors.has(msg)) {
                wordError = null;
            } else {
                wordError = msg;
            }
            await loadGame({ silent: true });
        }
    }

    function boggleCountdownSessionKey(g: GameRecord): string {
        return `PLAYING:${g.boggle.phaseEndsAt}`;
    }

    $effect(() => {
        const currentTick = tick;
        const g = game;
        if (typeof window === 'undefined' || uiPhase !== 'playing' || !g || g.status !== 'ACTIVE') {
            countdownSoundSessionKey = '';
            countdownSoundLastTick = -1;
            countdownSoundPrevSecs = null;
            return;
        }
        if (g.boggle.phase !== 'PLAYING' || !g.boggle.phaseEndsAt) {
            countdownSoundSessionKey = '';
            countdownSoundLastTick = -1;
            countdownSoundPrevSecs = null;
            return;
        }

        const sessionKey = boggleCountdownSessionKey(g);
        const sessionChanged = sessionKey !== countdownSoundSessionKey;
        if (sessionChanged) {
            countdownSoundSessionKey = sessionKey;
            countdownSoundPrevSecs = null;
        }
        if (!sessionChanged && currentTick === countdownSoundLastTick) return;

        countdownSoundLastTick = currentTick;
        const secs = Math.max(0, Math.ceil((g.boggle.phaseEndsAt - Date.now()) / 1000));
        if (secs > 0) {
            if (secs <= COUNTDOWN_WARNING_SECONDS) {
                playSoundSafe(audioSystem, SOUNDS.COUNTDOWN_TICK);
            }
            countdownSoundPrevSecs = secs;
            return;
        }
        if (countdownSoundPrevSecs !== null && countdownSoundPrevSecs > 0) {
            playSoundSafe(audioSystem, SOUNDS.TIME_UP);
        }
        countdownSoundPrevSecs = 0;
    });

    $effect(() => {
        tick;
        const g = game;
        if (!g) {
            timerExpiredPollScheduled = false;
            resultsExpiredPollScheduled = false;
            return;
        }

        if (g.boggle.phase === 'PLAYING') {
            resultsExpiredPollScheduled = false;
            if (secsLeft() === 0 && !timerExpiredPollScheduled) {
                timerExpiredPollScheduled = true;
                loadGame({ silent: true }).catch(() => {});
            }
            return;
        }

        timerExpiredPollScheduled = false;
        if (g.boggle.phase === 'RESULTS' && secsLeft() === 0 && !resultsExpiredPollScheduled) {
            resultsExpiredPollScheduled = true;
            loadGame({ silent: true }).catch(() => {});
        }
    });

    onMount(() => {
        loadGame();
        tickId = setInterval(() => tick++, 1000);
    });

    onDestroy(() => {
        stopWaitingPoll();
        stopPlayingPoll();
        if (tickId) clearInterval(tickId);
        wsClient?.disconnect();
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
        <div class="game-layout">
            {#if sidePanelOpen}
                <div
                    class="side-panel-backdrop"
                    onclick={() => (sidePanelOpen = false)}
                    onkeydown={e => e.key === 'Escape' && (sidePanelOpen = false)}
                    role="button"
                    tabindex="0"
                    aria-label="Close side panel"
                ></div>
            {/if}

            <div class="side-panel" class:open={sidePanelOpen}>
                <GameInfoPanel
                    game={g}
                    players={g.players}
                    {mySlotIndex}
                    isConnected={wsConnected}
                    {isGameOver}
                    onShowInstructions={() => (showInstructionsModal = true)}
                    onResign={() => (showQuitConfirm = true)}
                    onLeave={() => goto('/')}
                />
            </div>

            <div class="play-area">
                <div class="side-panel-toggle">
                    <IconButton
                        title={sidePanelOpen ? 'Close side panel' : 'Open side panel'}
                        onclick={() => (sidePanelOpen = !sidePanelOpen)}
                        aria-label="Toggle side panel"
                    >
                        {sidePanelOpen ? '✕' : '☰'}
                    </IconButton>
                </div>

                <div class="play-content">
                    {#key tick}
                        {#if bogglePhase === 'PLAYING'}
                            <p class="timer" data-testid="game-timer">{formatTimer(secsLeft())}</p>
                        {/if}
                    {/key}

                    {#if g.boggle.grid.length > 0}
                        <BoggleBoard grid={g.boggle.grid} />
                    {/if}

                    {#if bogglePhase === 'PLAYING' && mySlotIndex !== null && secsLeft() > 0}
                        <WordEntry
                            words={myWords}
                            disabled={!canEnterWords}
                            lastError={wordError}
                            onsubmit={handleAddWord}
                        />
                    {/if}

                    {#if isGameOver}
                        <BoggleResults game={g} players={g.players} />
                    {/if}
                </div>
            </div>
        </div>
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
                    <PlayerSlotCard {slotIndex} slotInfo={getSlotInfo(slotIndex)} />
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
        width: 100vw;
        height: 100dvh;
        overflow: hidden;
        background: #09090b;
    }

    .game-layout {
        display: flex;
        width: 100%;
        height: 100%;
    }

    .side-panel {
        width: 320px;
        height: 100%;
        background: rgba(15, 15, 26, 0.95);
        border-right: 1px solid #374151;
        overflow-y: auto;
        flex-shrink: 0;
    }

    .play-area {
        flex: 1;
        height: 100%;
        overflow-y: auto;
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        padding: clamp(0.5rem, 2vw, 1rem);
        box-sizing: border-box;
    }

    .play-content {
        width: 100%;
        max-width: min(100%, 40rem);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.75rem;
        font-size: 1.0625rem;
    }

    .side-panel-toggle {
        display: none;
    }

    .side-panel-backdrop {
        display: none;
    }

    @media (max-width: 1024px) {
        .side-panel {
            position: fixed;
            left: 0;
            top: 0;
            z-index: 1000;
            width: 320px;
            max-width: 85vw;
            transform: translateX(-100%);
            transition: transform 0.3s ease-in-out;
            box-shadow: 2px 0 8px rgba(0, 0, 0, 0.3);
        }

        .side-panel.open {
            transform: translateX(0);
        }

        .side-panel-backdrop {
            display: block;
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0, 0, 0, 0.5);
            z-index: 999;
            backdrop-filter: blur(2px);
        }

        .side-panel-toggle {
            display: block;
            position: fixed;
            top: 1rem;
            left: 1rem;
            z-index: 1001;
        }
    }

    @media (max-width: 768px) {
        .side-panel {
            width: 100%;
            max-width: 100%;
            max-height: 100vh;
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

    .timer {
        text-align: center;
        font-size: 2rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--game-accent-primary, #34d399);
        margin: 0;
    }

    .error-panel {
        color: #f87171;
        text-align: center;
    }
</style>

<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import {
        LoadingState,
        Button,
        CollapsibleSidePanel,
        GameInfoHeader,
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
    import SudokuGrid from '$lib/components/SudokuGrid.svelte';
    import GameInfoPanel from '$lib/components/GameInfoPanel.svelte';
    import GameCompleteModal from '$lib/components/GameCompleteModal.svelte';
    import { getWaitingRoomSlotInfo } from '$lib/client/waitingRoomSlotInfo';
    import { resolveGameLoad, type GameUiPhase } from '$lib/client/resolveGameLoad';
    import { findPlayerSlotByName } from 'multiplayer-framework/shared';
    import {
        canEditBoard,
        joinSudokuGame,
        saveSudokuPlayerSession
    } from '$lib/client/playerSession';
    import { getBoardForClient, getValidationForClient } from '$lib/client/boardView';
    import { getCandidatesByCell } from '$lib/game/candidates';
    import type { GridSize } from '$lib/game/constants';
    import { getErrorMessage } from '$lib/errorMessage';
    import { audioSystem, SOUNDS, playSoundSafe } from '$lib/client/audio';

    const storage = createClientStorage({ prefix: 'sudoku_race_' });
    const WAITING_POLL_MS = 2000;
    const PLAY_POLL_MS = 2500;

    type Phase = GameUiPhase;

    let uiPhase = $state<Phase>('loading');
    let game = $state<GameRecord | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let myPlayerName = $state<string | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let actionError = $state<string | null>(null);
    let starting = $state(false);
    let validating = $state(false);
    let selectedRow = $state<number | null>(null);
    let selectedCol = $state<number | null>(null);
    let showCandidates = $state(false);

    let wsClient: WebSocketClient<GameRecord> | null = null;
    let waitingPollId: ReturnType<typeof setInterval> | null = null;
    let playingPollId: ReturnType<typeof setInterval> | null = null;
    let showQuitConfirm = $state(false);
    let showInstructionsModal = $state(false);
    let sidePanelOpen = $state(false);
    let joining = $state(false);
    let joinError = $state<string | null>(null);
    let showCompleteModal = $state(true);
    let wasCompleted = $state(false);

    const gameId = $derived($page.params.gameId as string);
    const isHost = $derived(game != null && mySlotIndex !== null && mySlotIndex === game.hostSlotIndex);
    const joinedCount = $derived(game?.players.filter(p => p.name).length ?? 0);
    const canEdit = $derived(game && mySlotIndex !== null ? canEditBoard(game, mySlotIndex) : false);
    const myBoard = $derived(game ? getBoardForClient(game, mySlotIndex) : null);
    const myValidation = $derived(game ? getValidationForClient(game, mySlotIndex) : null);
    const gridSize = $derived(game?.sudoku.settings.gridSize ?? 9);
    const givens = $derived(game?.sudoku.givens ?? []);
    const allowValidation = $derived(game?.sudoku.settings.allowValidation ?? false);
    const allowPencilMarks = $derived(game?.sudoku.settings.allowPencilMarks ?? false);
    const digitOptions = $derived(
        Array.from({ length: gridSize }, (_, i) => i + 1)
    );
    const cellCandidates = $derived(
        showCandidates && allowPencilMarks && myBoard
            ? getCandidatesByCell(myBoard, gridSize as GridSize)
            : {}
    );
    const completedBoard = $derived(
        game?.sudoku.solution ??
            (game?.sudoku.settings.playMode === 'collaborative'
                ? game.sudoku.sharedBoard
                : myBoard)
    );

    $effect(() => {
        if (uiPhase === 'completed') {
            if (!wasCompleted) {
                showCompleteModal = true;
                wasCompleted = true;
            }
        } else {
            wasCompleted = false;
        }
    });

    function applyPollMode(mode: 'waiting' | 'playing' | 'none') {
        if (mode === 'waiting') {
            startWaitingPoll();
            return;
        }
        stopWaitingPoll();
        if (mode === 'playing') {
            startPlayingPoll();
            return;
        }
        stopPlayingPoll();
    }

    async function handleJoinFromDeepLink(name: string) {
        storage.savePlayerName(name);
        joining = true;
        joinError = null;
        try {
            const result = await joinSudokuGame(storage, gameId, name.trim());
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
                        saveSudokuPlayerSession(storage, gameId, {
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
            connectWebSocket();
            applyPollMode(resolved.pollMode);
        } catch (e) {
            if (!silent) {
                error = getErrorMessage(e) || 'Failed to load game';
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

    async function handleStart() {
        if (!game || mySlotIndex === null || starting) return;
        starting = true;
        actionError = null;
        try {
            const api = new GameApiClient(gameId);
            await api.start(mySlotIndex);
            await loadGame({ silent: true });
        } catch (e) {
            actionError = getErrorMessage(e) || 'Failed to start';
        } finally {
            starting = false;
        }
    }

    function handleSelect(row: number, col: number) {
        selectedRow = row;
        selectedCol = col;
    }

    async function setCellValue(value: number) {
        if (!game || mySlotIndex === null || selectedRow === null || selectedCol === null) return;
        if (!canEdit) return;

        actionError = null;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.setCell({
                playerSlotIndex: mySlotIndex,
                row: selectedRow,
                col: selectedCol,
                value
            });
            if (result.game) game = result.game;
        } catch (e) {
            actionError = getErrorMessage(e) || 'Failed to update cell';
        }
    }

    async function handleValidate() {
        if (!game || mySlotIndex === null || validating || !allowValidation) return;
        validating = true;
        actionError = null;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.validate(mySlotIndex);
            if (result.game) game = result.game;
        } catch (e) {
            actionError = getErrorMessage(e) || 'Validation failed';
        } finally {
            validating = false;
        }
    }

    function formatDigit(d: number): string {
        if (gridSize === 16 && d > 9) return String.fromCharCode(55 + d);
        return String(d);
    }

    function digitFromKey(key: string): number | null {
        if (key >= '1' && key <= '9') {
            const d = Number(key);
            return d <= gridSize ? d : null;
        }
        if (gridSize === 16 && /^[a-g]$/i.test(key)) {
            return key.toUpperCase().charCodeAt(0) - 55;
        }
        return null;
    }

    function isGivenAt(row: number, col: number): boolean {
        return !!givens[row]?.[col];
    }

    function moveSelection(dr: number, dc: number) {
        if (selectedRow === null || selectedCol === null) {
            for (let r = 0; r < gridSize; r++) {
                for (let c = 0; c < gridSize; c++) {
                    if (!isGivenAt(r, c)) {
                        handleSelect(r, c);
                        return;
                    }
                }
            }
            return;
        }

        let r = selectedRow;
        let c = selectedCol;
        const startR = r;
        const startC = c;
        do {
            r = (r + dr + gridSize) % gridSize;
            c = (c + dc + gridSize) % gridSize;
            if (!isGivenAt(r, c)) {
                handleSelect(r, c);
                return;
            }
        } while (r !== startR || c !== startC);
    }

    function handleWindowKeydown(e: KeyboardEvent) {
        if (uiPhase !== 'playing' || showQuitConfirm || showInstructionsModal) return;
        if (!canEdit) return;

        const target = e.target;
        if (
            target instanceof HTMLInputElement ||
            target instanceof HTMLTextAreaElement ||
            target instanceof HTMLSelectElement ||
            (target instanceof HTMLElement && target.isContentEditable)
        ) {
            return;
        }

        const digit = digitFromKey(e.key);
        if (digit !== null) {
            if (selectedRow !== null && selectedCol !== null && !isGivenAt(selectedRow, selectedCol)) {
                e.preventDefault();
                void setCellValue(digit);
            }
            return;
        }

        if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
            if (selectedRow !== null && selectedCol !== null && !isGivenAt(selectedRow, selectedCol)) {
                e.preventDefault();
                void setCellValue(0);
            }
            return;
        }

        const moves: Record<string, [number, number]> = {
            ArrowUp: [-1, 0],
            ArrowDown: [1, 0],
            ArrowLeft: [0, -1],
            ArrowRight: [0, 1]
        };
        const move = moves[e.key];
        if (move) {
            e.preventDefault();
            moveSelection(move[0], move[1]);
        }
    }

    onMount(() => {
        void loadGame();
    });

    onDestroy(() => {
        stopWaitingPoll();
        stopPlayingPoll();
        wsClient?.disconnect();
    });
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle={GAME_TITLE}
        subtitle={GAME_INSTRUCTIONS_SUBTITLE}
        userName={myPlayerName ?? undefined}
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
        message="Return to the home screen?"
        confirmText="Leave"
        onconfirm={() => goto('/')}
        oncancel={() => (showQuitConfirm = false)}
    />
{/if}

{#if (uiPhase === 'playing' || uiPhase === 'completed') && game && myBoard}
    {@const g = game}
    {@const isGameOver = uiPhase === 'completed'}
    <div data-testid="game-interface" class="game-interface">
        <CollapsibleSidePanel bind:open={sidePanelOpen} mainClass="sudoku-game-main">
            {#snippet panel()}
                <GameInfoPanel
                    game={g}
                    {mySlotIndex}
                    isConnected={wsConnected}
                    {isGameOver}
                    {showCandidates}
                    {allowPencilMarks}
                    {allowValidation}
                    {validating}
                    onToggleShowCandidates={() => (showCandidates = !showCandidates)}
                    onValidate={handleValidate}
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
                        {#if isGameOver}
                            <div class="complete-area" data-testid="results-view">
                                {#if completedBoard}
                                    <div class="complete-background" aria-hidden="true">
                                        <SudokuGrid
                                            board={completedBoard}
                                            {givens}
                                            {gridSize}
                                            editable={false}
                                        />
                                    </div>
                                {/if}
                                <GameCompleteModal
                                    isOpen={showCompleteModal}
                                    game={g}
                                    {mySlotIndex}
                                    onClose={() => (showCompleteModal = false)}
                                />
                            </div>
                        {:else}
                            <div class="play-panel">
                                <SudokuGrid
                                    board={myBoard}
                                    {givens}
                                    {gridSize}
                                    validation={myValidation}
                                    {selectedRow}
                                    {selectedCol}
                                    {cellCandidates}
                                    editable={canEdit}
                                    onSelect={handleSelect}
                                />

                                <div class="numpad" data-testid="sudoku-numpad">
                                    {#each digitOptions as d}
                                        <Button variant="ghost" size="sm" onclick={() => setCellValue(d)}>
                                            {formatDigit(d)}
                                        </Button>
                                    {/each}
                                    <Button variant="ghost" size="sm" onclick={() => setCellValue(0)}>
                                        Clear
                                    </Button>
                                </div>

                                {#if actionError}
                                    <p class="action-err">{actionError}</p>
                                {/if}
                            </div>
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
        <div data-testid="waiting-room" class="waiting-room">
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
            <div class="slot-grid">
                {#each Array.from({ length: game.maxPlayers }, (_, i) => i) as slotIndex (slotIndex)}
                    <PlayerSlotCard
                        {slotIndex}
                        slotInfo={getWaitingRoomSlotInfo(game, slotIndex, mySlotIndex, myPlayerName)}
                    />
                {/each}
            </div>
            {#if isHost}
                <Button variant="primary" disabled={starting} onclick={handleStart} data-testid="start-game-button">
                    {starting ? 'Starting…' : 'Start game'}
                </Button>
            {/if}
            {#if actionError}
                <p class="action-err">{actionError}</p>
            {/if}
        </div>
    {:else if game && !myBoard}
        <div class="error-panel">
            <p>Board not available. Try refreshing.</p>
            <Button variant="primary" onclick={() => loadGame()}>Reload</Button>
        </div>
    {/if}
</div>
{/if}

<style>
    .game-page {
        min-height: 100dvh;
        padding: 1rem;
        max-width: 56rem;
        margin: 0 auto;
        box-sizing: border-box;
    }

    .waiting-room {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    .slot-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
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
    .game-interface :global(.sudoku-game-main) {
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
        padding:
            max(3rem, calc(0.5rem + env(safe-area-inset-top, 0px)))
            max(0.5rem, env(safe-area-inset-right, 0px))
            max(0.5rem, env(safe-area-inset-bottom, 0px))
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
        --board-chrome: 9.5rem;
        --sudoku-board-max: min(
            100%,
            calc(100dvh - var(--board-chrome) - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))
        );
    }

    .play-panel {
        width: min(100%, var(--sudoku-board-max));
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 0.75rem;
        flex-shrink: 0;
    }

    .play-panel :global([data-testid='sudoku-grid']) {
        width: 100%;
        max-width: 100%;
        align-self: center;
    }

    .complete-area {
        position: relative;
        width: min(100%, var(--sudoku-board-max));
        display: flex;
        flex-direction: column;
        align-items: center;
        flex-shrink: 0;
    }

    .complete-background {
        width: 100%;
        opacity: 0.35;
        filter: saturate(0.85);
        pointer-events: none;
    }

    .complete-background :global([data-testid='sudoku-grid']) {
        width: 100%;
        max-width: 100%;
    }

    .numpad {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(2.5rem, 1fr));
        gap: 0.35rem;
        width: 100%;
        max-width: 100%;
        margin-inline: auto;
    }

    @media (min-width: 1025px) {
        .play-area {
            align-items: stretch;
            padding: 1rem 1.5rem 1.5rem;
        }

        .play-content {
            align-self: stretch;
            justify-content: center;
            gap: 1rem;
            --board-chrome: 5.5rem;
        }

        .play-panel {
            margin-inline: auto;
        }
    }

    @media (max-height: 32rem) {
        .play-content {
            --board-chrome: 8rem;
            gap: 0.35rem;
        }
    }

    .action-err,
    .error-panel p {
        color: #f87171;
        font-size: 0.875rem;
    }

    .error-panel {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        align-items: flex-start;
        padding: 2rem 0;
    }
</style>

<script lang="ts">
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import { untrack } from 'svelte';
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
    import SudokuGrid from '#lib/components/SudokuGrid.svelte';
    import SudokuWaitingView from '#lib/components/SudokuWaitingView.svelte';
    import { playWindows } from '#lib/config/playWindows.js';
    import GameInfoPanel from '#lib/components/GameInfoPanel.svelte';
    import GameCompleteModal from '#lib/components/GameCompleteModal.svelte';
    import { canEditBoard, joinSudokuGame, saveSudokuPlayerSession } from '#lib/client/playerSession.js';
    import { getBoardForClient, getValidationForClient } from '#lib/client/boardView.js';
    import { createCellDigitTracker } from '#lib/client/cellDigitTarget.js';
    import {
        clearGameNotes,
        clearNotesForFilledCells,
        loadNotes,
        pruneStaleNotes,
        setNote,
        type CellNotesMap
    } from '#lib/client/cellNotesStorage.js';
    import { getCandidatesByCell } from '#lib/game/candidates.js';
    import type { GridSize } from '#lib/game/constants.js';
    import { getErrorMessage } from '#lib/errorMessage.js';
    import { audioSystem, SOUNDS, playSoundSafe } from '#lib/client/audio/index.js';
    import CellNoteModal from '#lib/components/CellNoteModal.svelte';

    const storage = createClientStorage({ prefix: 'sudoku_race_' });

    let wsConnected = $state(false);
    let actionError = $state<string | null>(null);
    let starting = $state(false);
    let selectedRow = $state<number | null>(null);
    let selectedCol = $state<number | null>(null);
    const digitTracker = createCellDigitTracker();
    let showCandidates = $state(false);
    let cellNotes = $state<CellNotesMap>({});
    let showNoteModal = $state(false);
    let noteModalRow = $state(0);
    let noteModalCol = $state(0);

    let showQuitConfirm = $state(false);
    let showInstructionsModal = $state(false);
    let sidePanelOpen = $state(false);
    let showCompleteModal = $state(true);
    let wasCompleted = $state(false);
    let mistakesGlow = $state(false);
    let lastRemainingMistakes = $state<number | null>(null);
    let glowTimer: ReturnType<typeof setTimeout> | null = null;
    let rematchBusy = $state(false);
    let rematchError = $state<string | null>(null);
    let rematchArriveSentForGameId = $state<string | null>(null);
    let loadedGameId: string | null = null;

    const gameId = $derived(page.params.gameId as string);

    const room = useNamedSeatGameRoom<GameRecord>({
        gameId: () => gameId,
        // A remembered name prefills the form, but only a room record can resume a seat.
        storage: { ...storage, loadPlayerName: () => null },
        fetchGame: slot => new GameApiClient(gameId).getGameState(slot ?? 0),
        joinGame: (id, name) => joinSudokuGame(storage, id, name).then(r => ({ player: r.player })),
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
    const canEdit = $derived(
        room.game && room.mySlotIndex !== null ? canEditBoard(room.game, room.mySlotIndex) : false
    );
    const myBoard = $derived(room.game ? getBoardForClient(room.game, room.mySlotIndex) : null);
    const myValidation = $derived(room.game ? getValidationForClient(room.game, room.mySlotIndex) : null);
    const gridSize = $derived(room.game?.sudoku.settings.gridSize ?? 9);
    const givens = $derived(room.game?.sudoku.givens ?? []);
    const allowPencilMarks = $derived(room.game?.sudoku.settings.allowPencilMarks ?? false);
    const allowCellNotes = $derived(room.game?.sudoku.settings.allowCellNotes ?? false);
    const allowValidation = $derived(room.game?.sudoku.settings.allowValidation ?? false);
    const showValidationReasons = $derived(
        allowValidation && (room.game?.sudoku.settings.showValidationReasons ?? false)
    );
    const enteredBySlot = $derived(room.game?.sudoku.enteredBySlot ?? null);
    const highlightedSlotIndex = $derived.by(() => {
        if (!room.game || selectedRow === null || selectedCol === null) return null;
        if (givens[selectedRow]?.[selectedCol]) return null;
        const slot = enteredBySlot?.[selectedRow]?.[selectedCol];
        return slot !== undefined && slot >= 0 ? slot : null;
    });
    const digitOptions = $derived.by(() => {
        const all = Array.from({ length: gridSize }, (_, i) => i + 1);
        if (!myBoard) return all;
        return all.filter((d) => !digitInEveryBox(myBoard, d));
    });
    const cellCandidates = $derived(
        showCandidates && allowPencilMarks && myBoard ? getCandidatesByCell(myBoard, gridSize as GridSize) : {}
    );
    const selectedCellLockedByTeammate = $derived.by(() => {
        if (!allowValidation || room.mySlotIndex === null || selectedRow === null || selectedCol === null) {
            return false;
        }
        if (myValidation?.[selectedRow]?.[selectedCol] !== 'correct') return false;
        const credited = enteredBySlot?.[selectedRow]?.[selectedCol];
        return credited !== undefined && credited >= 0 && credited !== room.mySlotIndex;
    });
    const canEditSelectedCell = $derived(
        canEdit &&
            selectedRow !== null &&
            selectedCol !== null &&
            !(givens[selectedRow]?.[selectedCol]) &&
            !selectedCellLockedByTeammate
    );
    const canEditSelectedNote = $derived(
        allowCellNotes &&
            canEditSelectedCell &&
            (myBoard?.[selectedRow!]?.[selectedCol!] ?? 0) === 0
    );
    const noteModalInitial = $derived(cellNotes[`${noteModalRow},${noteModalCol}`] ?? '');
    const completedBoard = $derived(
        room.game?.sudoku.solution ??
            (room.game?.sudoku.settings.playMode === 'collaborative'
                ? room.game.sudoku.sharedBoard
                : myBoard)
    );
    const mistakeLimit = $derived(room.game?.sudoku.settings.mistakeLimit ?? 0);
    const remainingMistakes = $derived.by(() => {
        if (!room.game || room.mySlotIndex === null || mistakeLimit <= 0) return null;
        const used = room.game.sudoku.mistakesBySlot?.[String(room.mySlotIndex)] ?? 0;
        return Math.max(0, mistakeLimit - used);
    });

    function triggerMistakeFeedback() {
        playSoundSafe(audioSystem, SOUNDS.TIME_UP);
        mistakesGlow = true;
        if (glowTimer) clearTimeout(glowTimer);
        glowTimer = setTimeout(() => {
            mistakesGlow = false;
            glowTimer = null;
        }, 650);
    }

    $effect(() => {
        const id = gameId;
        const slot = room.mySlotIndex;
        if (!id || slot === null) {
            cellNotes = {};
            return;
        }
        pruneStaleNotes();
        cellNotes = loadNotes(id, slot);
    });

    $effect(() => {
        const id = gameId;
        const slot = room.mySlotIndex;
        const board = myBoard;
        if (!id || slot === null || !board || !allowCellNotes) return;
        const next = clearNotesForFilledCells(id, slot, board);
        const prevKeys = Object.keys(cellNotes);
        const nextKeys = Object.keys(next);
        if (
            prevKeys.length === nextKeys.length &&
            nextKeys.every(k => cellNotes[k] === next[k])
        ) {
            return;
        }
        cellNotes = next;
    });

    $effect(() => {
        if (room.uiPhase === 'completed') {
            if (!wasCompleted) {
                showCompleteModal = true;
                wasCompleted = true;
                if (room.mySlotIndex !== null) {
                    clearGameNotes(gameId, room.mySlotIndex);
                    cellNotes = {};
                }
            }
        } else {
            wasCompleted = false;
        }
    });

    $effect(() => {
        const remaining = remainingMistakes;
        if (remaining === null) {
            lastRemainingMistakes = null;
            return;
        }
        if (
            lastRemainingMistakes !== null &&
            remaining < lastRemainingMistakes &&
            room.uiPhase === 'playing'
        ) {
            triggerMistakeFeedback();
        }
        lastRemainingMistakes = remaining;
    });

    $effect(() => {
        const g = room.game;
        const slot = room.mySlotIndex;
        if (!g || room.uiPhase !== 'waiting' || slot === null) return;
        if (g.status !== 'PENDING') return;
        // Rematch lobbies track arrival so the puzzle starts when everyone is present.
        if (g.rematchArrivedSlots === undefined) return;
        if (rematchArriveSentForGameId === g.gameId) return;
        rematchArriveSentForGameId = g.gameId;
        void announceRematchArrival(slot);
    });

    useWaitingRoomSync({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (room.mySlotIndex !== null ? String(room.mySlotIndex) : undefined),
        enabled: () =>
            room.uiPhase === 'waiting' || room.uiPhase === 'playing' || room.uiPhase === 'completed',
        pollMode: () => room.syncPollMode(),
        fetchState: () => {
            void room.loadGame({ silent: true });
        },
        onConnectionChange: connected => {
            wsConnected = connected;
        }
    });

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

    function resetClientPlayState() {
        showCompleteModal = true;
        wasCompleted = false;
        rematchBusy = false;
        rematchError = null;
        rematchArriveSentForGameId = null;
        actionError = null;
        starting = false;
        selectedRow = null;
        selectedCol = null;
        digitTracker.clear();
        showCandidates = false;
        cellNotes = {};
        showNoteModal = false;
        mistakesGlow = false;
        lastRemainingMistakes = null;
        if (glowTimer) {
            clearTimeout(glowTimer);
            glowTimer = null;
        }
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
            saveSudokuPlayerSession(storage, rematchId, {
                slotIndex: named.slotIndex,
                name: named.name
            });
        }

        showCompleteModal = false;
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
            showCompleteModal = true;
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
            showCompleteModal = true;
        } finally {
            rematchBusy = false;
        }
    }

    async function handleStart() {
        if (!room.game || room.mySlotIndex === null || starting) return;
        starting = true;
        actionError = null;
        try {
            const api = new GameApiClient(gameId);
            await api.start(room.mySlotIndex);
            await room.loadGame({ silent: true });
        } catch (e) {
            actionError = getErrorMessage(e) || 'Failed to start';
        } finally {
            starting = false;
        }
    }

    function handleSelect(row: number, col: number) {
        digitTracker.select(row, col);
        selectedRow = row;
        selectedCol = col;
    }

    function handleCellPointerDown(row: number, col: number, event: PointerEvent) {
        digitTracker.onCellPointerDown(row, col, event.pointerId, event.timeStamp);
    }

    function handleCellPointerUp(row: number, col: number, event: PointerEvent) {
        digitTracker.onCellPointerUp(row, col, event.pointerId, event.timeStamp);
        const sel = digitTracker.getSelected();
        selectedRow = sel?.row ?? null;
        selectedCol = sel?.col ?? null;
    }

    function handleNumpadPointerDown(event: PointerEvent) {
        digitTracker.onNumpadPointerDown(event.pointerId, event.timeStamp);
    }

    function syncSelectionFromTracker() {
        const sel = digitTracker.getSelected();
        selectedRow = sel?.row ?? null;
        selectedCol = sel?.col ?? null;
    }

    function openNotesForCell(row: number, col: number) {
        if (!allowCellNotes || !canEdit) return;
        if (isGivenAt(row, col) || (myBoard?.[row]?.[col] ?? 0) !== 0) return;
        digitTracker.select(row, col);
        selectedRow = row;
        selectedCol = col;
        noteModalRow = row;
        noteModalCol = col;
        showNoteModal = true;
    }

    function openNotesForSelection() {
        if (selectedRow === null || selectedCol === null) return;
        openNotesForCell(selectedRow, selectedCol);
    }

    function saveCellNote(text: string) {
        if (room.mySlotIndex === null) return;
        cellNotes = setNote(gameId, room.mySlotIndex, noteModalRow, noteModalCol, text);
        showNoteModal = false;
    }

    function clearCellNote() {
        if (room.mySlotIndex === null) return;
        cellNotes = setNote(gameId, room.mySlotIndex, noteModalRow, noteModalCol, '');
        showNoteModal = false;
    }

    function leaveGame() {
        if (room.mySlotIndex !== null) {
            clearGameNotes(gameId, room.mySlotIndex);
            cellNotes = {};
        }
        void goto('/');
    }

    async function setCellValue(value: number, eventTime?: number) {
        const target =
            eventTime !== undefined ? digitTracker.digitTarget(eventTime) : digitTracker.getSelected();
        if (!target || !room.game || room.mySlotIndex === null) return;
        if (!canEditCell(target.row, target.col)) return;

        const row = target.row;
        const col = target.col;
        digitTracker.onDigitApplied();
        syncSelectionFromTracker();
        if (selectedRow === null || selectedCol === null) {
            digitTracker.select(row, col);
            selectedRow = row;
            selectedCol = col;
        }

        actionError = null;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.setCell({
                playerSlotIndex: room.mySlotIndex,
                row,
                col,
                value
            });
            if (result.game) {
                room.game = result.game;
                if (result.gameEnded || result.game.status === 'COMPLETED') {
                    room.uiPhase = 'completed';
                }
            }
        } catch (e) {
            actionError = getErrorMessage(e) || 'Failed to update cell';
        }
    }

    function digitInEveryBox(board: number[][], digit: number): boolean {
        const n = board.length;
        const box = Math.sqrt(n);
        for (let br = 0; br < box; br++) {
            for (let bc = 0; bc < box; bc++) {
                let found = false;
                for (let r = 0; r < box && !found; r++) {
                    for (let c = 0; c < box; c++) {
                        if (board[br * box + r][bc * box + c] === digit) {
                            found = true;
                            break;
                        }
                    }
                }
                if (!found) return false;
            }
        }
        return true;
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

    function isCellLockedByTeammate(row: number, col: number): boolean {
        if (!allowValidation || room.mySlotIndex === null) return false;
        if (myValidation?.[row]?.[col] !== 'correct') return false;
        const credited = enteredBySlot?.[row]?.[col];
        return credited !== undefined && credited >= 0 && credited !== room.mySlotIndex;
    }

    function canEditCell(row: number, col: number): boolean {
        return canEdit && !isGivenAt(row, col) && !isCellLockedByTeammate(row, col);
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
        if (room.uiPhase !== 'playing' || showQuitConfirm || showInstructionsModal || showNoteModal) return;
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

        if (e.key === 'n' || e.key === 'N') {
            if (canEditSelectedNote) {
                e.preventDefault();
                openNotesForSelection();
            }
            return;
        }

        const digit = digitFromKey(e.key);
        if (digit !== null) {
            if (canEditSelectedCell) {
                e.preventDefault();
                void setCellValue(digit);
            }
            return;
        }

        if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
            if (canEditSelectedCell) {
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

    $effect(() => {
        const id = gameId;
        if (!id || id === loadedGameId) return;
        loadedGameId = id;
        untrack(() => {
            resetClientPlayState();
            void room.loadGame();
        });
    });
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle={GAME_TITLE}
        subtitle={GAME_INSTRUCTIONS_SUBTITLE}
        userName={room.myPlayerName ?? undefined}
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
        onconfirm={leaveGame}
        oncancel={() => (showQuitConfirm = false)}
    />
{/if}

{#if allowCellNotes}
    <CellNoteModal
        isOpen={showNoteModal}
        initialText={noteModalInitial}
        row={noteModalRow}
        col={noteModalCol}
        onSave={saveCellNote}
        onClear={clearCellNote}
        onClose={() => (showNoteModal = false)}
    />
{/if}

{#if (room.uiPhase === 'playing' || room.uiPhase === 'completed') && room.game && myBoard}
    {@const g = room.game}
    {@const isGameOver = room.uiPhase === 'completed'}
    <div data-testid="game-interface" class="game-interface">
        <CollapsibleSidePanel bind:open={sidePanelOpen} mainClass="sudoku-game-main">
            {#snippet panel()}
                <GameInfoPanel
                    game={g}
                    mySlotIndex={room.mySlotIndex}
                    isConnected={wsConnected}
                    {isGameOver}
                    {showCandidates}
                    {allowPencilMarks}
                    {allowCellNotes}
                    {canEditSelectedNote}
                    {highlightedSlotIndex}
                    {remainingMistakes}
                    {mistakesGlow}
                    onToggleShowCandidates={() => (showCandidates = !showCandidates)}
                    onOpenSelectedNotes={openNotesForSelection}
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructionsModal = true;
                    }}
                    onResign={() => {
                        sidePanelOpen = false;
                        showQuitConfirm = true;
                    }}
                    onLeave={leaveGame}
                />
            {/snippet}
            {#snippet main()}
                <div class="play-area">
                    <div class="play-content">
                        {#if isGameOver}
                            <div class="complete-area" data-testid="results-view">
                                {#if completedBoard}
                                    <div class="complete-background" aria-hidden="true">
                                        <SudokuGrid board={completedBoard} {givens} {gridSize} editable={false} />
                                    </div>
                                {/if}
                                <GameCompleteModal
                                    isOpen={showCompleteModal}
                                    game={g}
                                    mySlotIndex={room.mySlotIndex}
                                    {rematchBusy}
                                    {rematchError}
                                    onClose={() => (showCompleteModal = false)}
                                    onRematch={handleRematch}
                                    onJoinRematch={g.rematchGameId ? handleJoinRematch : undefined}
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
                                    {cellNotes}
                                    {allowCellNotes}
                                    {showValidationReasons}
                                    {allowValidation}
                                    {enteredBySlot}
                                    players={g.players}
                                    mySlotIndex={room.mySlotIndex}
                                    editable={canEdit}
                                    onSelect={handleSelect}
                                    onCellPointerDown={handleCellPointerDown}
                                    onCellPointerUp={handleCellPointerUp}
                                    onOpenNotes={openNotesForCell}
                                />

                                <div class="numpad" data-testid="sudoku-numpad">
                                    {#each digitOptions as d}
                                        <Button
                                            variant="secondary"
                                            size="md"
                                            onclick={e => setCellValue(d, e.timeStamp)}
                                            onpointerdown={handleNumpadPointerDown}
                                            disabled={!canEditSelectedCell}
                                        >
                                            {formatDigit(d)}
                                        </Button>
                                    {/each}
                                    <Button
                                        variant="secondary"
                                        size="md"
                                        onclick={e => setCellValue(0, e.timeStamp)}
                                        onpointerdown={handleNumpadPointerDown}
                                        disabled={!canEditSelectedCell}
                                    >
                                        Clear
                                    </Button>
                                    {#if allowCellNotes}
                                        <Button
                                            variant="secondary"
                                            size="md"
                                            onclick={openNotesForSelection}
                                            disabled={!canEditSelectedNote}
                                            data-testid="numpad-notes-btn"
                                            title={canEditSelectedNote
                                                ? 'Edit private note (N)'
                                                : 'Select an empty cell to add a note'}
                                        >
                                            Notes
                                        </Button>
                                    {/if}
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
        {#if room.uiPhase === 'loading'}
            <LoadingState loading={true} loadingText="Loading game..." />
        {:else if room.uiPhase === 'error'}
            <div class="error-panel">
                <p>{room.error}</p>
                <Button variant="primary" onclick={() => goto('/')}>Home</Button>
            </div>
        {:else if room.uiPhase === 'waiting' && room.game}
            <SudokuWaitingView
                {room}
                game={room.game}
                {joinedCount}
                {wsConnected}
                {isHost}
                {starting}
                {storage}
                playWindowSchedule={playWindows}
                onStart={handleStart}
            />
            {#if actionError}
                <p class="action-err">{actionError}</p>
            {/if}
        {:else if room.game && !myBoard}
            <div class="error-panel">
                <p>Board not available. Try refreshing.</p>
                <Button variant="primary" onclick={() => room.loadGame()}>Reload</Button>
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
        grid-template-columns: repeat(auto-fit, minmax(3.25rem, 1fr));
        gap: 0.5rem;
        width: 100%;
        max-width: 100%;
        margin-inline: auto;
        position: relative;
        z-index: 4;
        background: #09090b;
        padding-top: 0.15rem;
    }

    .numpad :global(.btn-base) {
        min-height: 2.75rem;
        font-size: 1.2rem;
        font-weight: 700;
        color: var(--text-primary);
        border: 2px solid var(--game-accent-primary);
        background: rgba(52, 211, 153, 0.12);
    }

    .numpad :global(.btn-base:hover:not(.btn-disabled):not(.btn-loading)) {
        color: white;
        background: rgba(52, 211, 153, 0.28);
        border-color: var(--game-accent-primary);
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

<script lang="ts">
    import { onMount } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import {
        LoadingState,
        Button,
        CollapsibleSidePanel,
        ConfirmationModal,
        GameInstructionsModal,
        useNamedSeatGameRoom,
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
    import BabbleBoard from '$lib/components/board/BabbleBoard.svelte';
    import BabbleRack from '$lib/components/board/BabbleRack.svelte';
    import BabbleWaitingView from '$lib/components/BabbleWaitingView.svelte';
    import GameInfoPanel from '$lib/components/panels/GameInfoPanel.svelte';
    import type { HintPlay } from '$lib/game/hints/moveFinder';
    import { matchHintIndex, resolveHintPreview } from '$lib/game/hints/hintPreview';
    import {
        confirmBlankOnDraft,
        draftFromHint,
        draftToPlacements,
        placeTileOnCell,
        rackTilesAvailable,
        reconcileDraft as reconcileDraftAgainstGame,
        type BlankPrompt,
        type DraftMap
    } from '$lib/game/ui/draftBoard';
    import { hintsForTurn, retainSelectedHint } from '$lib/game/ui/hintClient';
    import { canAct, joinBabbleGame } from '$lib/client/playerSession';
    import { getErrorMessage } from '$lib/errorMessage';
    import { audioSystem, SOUNDS, playSoundSafe } from '$lib/client/audio';

    const storage = createClientStorage({ prefix: 'babble_' });

    let wsConnected = $state(false);
    let starting = $state(false);
    let actionError = $state<string | null>(null);
    let toast = $state<string | null>(null);
    let toastTimer: ReturnType<typeof setTimeout> | null = null;
    let showQuitConfirm = $state(false);
    let showInstructionsModal = $state(false);
    let sidePanelOpen = $state(false);
    let exchanging = $state(false);

    /** Private draft: cell key -> tile + blankAs */
    let draft = $state<DraftMap>({});
    let selectedIds = $state<string[]>([]);
    let dragTileId = $state<string | null>(null);
    let blankPrompt = $state<BlankPrompt | null>(null);
    let blankLetter = $state('A');

    let hints = $state<HintPlay[]>([]);
    /** Selected top-play preview; kept as the play itself so WS polls don't wipe it. */
    let selectedHint = $state<HintPlay | null>(null);

    const gameId = $derived($page.params.gameId as string);
    const blankLetterValid = $derived(/^[A-Za-z]$/.test(blankLetter.trim()));

    const room = useNamedSeatGameRoom<GameRecord>({
        gameId: () => gameId,
        storage,
        fetchGame: slot => new GameApiClient(gameId).getGameState(slot ?? 0),
        joinGame: (id, name) => joinBabbleGame(storage, id, name).then(r => ({ player: r.player })),
        persistSlotOnNameMatch: true,
        getErrorMessage,
        onAfterLoad: ({ uiPhase, previousUiPhase, game }) => {
            if (previousUiPhase === 'waiting' && uiPhase === 'playing') {
                playSoundSafe(audioSystem, SOUNDS.GAME_STARTED);
            }
            syncDraftFromGame(game);
            refreshHints(game);
        }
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
    const canPlay = $derived(
        room.game && room.mySlotIndex !== null ? canAct(room.game, room.mySlotIndex) : false
    );
    const hintIndex = $derived(matchHintIndex(hints, selectedHint));
    const preview = $derived(resolveHintPreview(selectedHint, myRack));

    useWaitingRoomSync({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (room.mySlotIndex !== null ? String(room.mySlotIndex) : undefined),
        enabled: () => room.uiPhase === 'waiting' || room.uiPhase === 'playing',
        pollMode: () => room.syncPollMode(),
        fetchState: () => {
            void room.loadGame({ silent: true });
        },
        onConnectionChange: connected => {
            wsConnected = connected;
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

    function syncDraftFromGame(game: GameRecord) {
        const rack = game.babble.racks[String(room.mySlotIndex)] ?? [];
        const result = reconcileDraftAgainstGame(draft, game.babble.board, rack);
        draft = result.draft;
        if (result.clearedCount > 0) {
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
        if (!canPlay || !room.game || exchanging) return;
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
    }

    function confirmBlank() {
        if (!blankPrompt) return;
        try {
            draft = confirmBlankOnDraft(draft, blankPrompt, blankLetter);
            selectedIds = selectedIds.filter(id => id !== blankPrompt!.tile.id);
            blankPrompt = null;
            dragTileId = null;
            actionError = null;
        } catch (e) {
            actionError = getErrorMessage(e) || 'Invalid blank letter';
        }
    }

    function recall() {
        draft = {};
        selectedIds = [];
        selectedHint = null;
    }

    function clearSelection() {
        selectedIds = [];
    }

    function applyHint(index: number) {
        const hint = hints[index];
        if (!hint) return;
        try {
            draft = draftFromHint(hint, myRack);
            selectedIds = [];
            selectedHint = hint;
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

    async function submitPlay() {
        if (!room.game || room.mySlotIndex === null) return;
        actionError = null;
        try {
            const res = await new GameApiClient(gameId).place({
                playerSlotIndex: room.mySlotIndex,
                placements: draftToPlacements(draft)
            });
            if (!res.ok) {
                actionError = rejectMessage(res.reason, res.invalidWords);
                return;
            }
            draft = {};
            selectedIds = [];
            await room.loadGame({ silent: true });
            refreshHints();
        } catch (e) {
            actionError = getErrorMessage(e) || 'Failed to submit';
        }
    }

    async function passTurn() {
        if (room.mySlotIndex === null) return;
        actionError = null;
        try {
            await new GameApiClient(gameId).pass({ playerSlotIndex: room.mySlotIndex });
            draft = {};
            await room.loadGame({ silent: true });
            refreshHints();
        } catch (e) {
            actionError = getErrorMessage(e) || 'Failed to pass';
        }
    }

    async function exchangeTiles() {
        if (room.mySlotIndex === null || selectedIds.length === 0) return;
        actionError = null;
        try {
            const res = await new GameApiClient(gameId).exchange({
                playerSlotIndex: room.mySlotIndex,
                tileIds: selectedIds
            });
            if (!res.ok) {
                actionError = res.reason ?? 'Exchange failed';
                return;
            }
            draft = {};
            selectedIds = [];
            exchanging = false;
            await room.loadGame({ silent: true });
            refreshHints();
        } catch (e) {
            actionError = getErrorMessage(e) || 'Failed to exchange';
        }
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

    onMount(() => {
        void room.loadGame();
    });
</script>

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
        <BabbleWaitingView
            {room}
            game={room.game}
            {joinedCount}
            {wsConnected}
            {isHost}
            {starting}
            {storage}
            onHostStart={handleHostStart}
            onShowHelp={() => (showInstructionsModal = true)}
            onShowQuit={() => (showQuitConfirm = true)}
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
                    {isGameOver}
                    {hints}
                    {hintIndex}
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
                    onLeave={() => goto('/')}
                />
            {/snippet}
            {#snippet main()}
                <div class="play-area">
                    {#if toast}
                        <div class="toast" data-testid="draft-toast">{toast}</div>
                    {/if}
                    <div class="play-content">
                        <BabbleBoard
                            board={g.babble.board}
                            premiums={g.babble.premiums}
                            {draft}
                            {preview}
                            onCellDrop={placeOnCell}
                            onCellClick={placeOnCell}
                        />
                        <BabbleRack
                            rack={rackTilesAvailable(myRack, draft)}
                            {selectedIds}
                            disabled={!canPlay || g.status !== 'ACTIVE'}
                            onSelect={onSelectTile}
                            onDragStart={onDragStart}
                        />
                        {#if actionError}
                            <p class="err" data-testid="play-error">{actionError}</p>
                        {/if}
                        <div class="actions">
                            <Button
                                variant="primary"
                                disabled={!canPlay || Object.keys(draft).length === 0}
                                onclick={submitPlay}
                            >
                                Submit
                            </Button>
                            <Button variant="secondary" disabled={!canPlay} onclick={passTurn}>Pass</Button>
                            <Button
                                variant="secondary"
                                disabled={!canPlay || g.babble.bag.length === 0}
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
                                    disabled={selectedIds.length === 0}
                                    onclick={exchangeTiles}
                                >
                                    Confirm exchange
                                </Button>
                            {/if}
                            <Button variant="ghost" onclick={recall}>Recall</Button>
                            <Button variant="ghost" onclick={clearSelection}>Clear selection</Button>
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

    .err {
        color: #fb7185;
        margin: 0;
        font-size: 0.875rem;
    }

    .toast {
        position: absolute;
        top: max(0.5rem, env(safe-area-inset-top, 0px));
        left: 50%;
        transform: translateX(-50%);
        z-index: 5;
        padding: 0.5rem 0.75rem;
        border-radius: 0.5rem;
        background: #14532d;
        color: #bbf7d0;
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

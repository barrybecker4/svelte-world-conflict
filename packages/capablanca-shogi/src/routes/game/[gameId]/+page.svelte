<script lang="ts">
    import { onMount } from 'svelte';
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import {
        LoadingState,
        Spinner,
        Button,
        GameInstructionsModal,
        ConfirmationModal,
        useWaitingRoomSync,
        RematchActions,
        playPath,
        LOBBY_HOME_PATH
    } from 'shared-ui';
    import CapablancaWaitingRoom from '#lib/components/CapablancaWaitingRoom.svelte';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import Board from '#lib/components/Board.svelte';
    import CapturePool from '#lib/components/CapturePool.svelte';
    import GameInfoPanel from '#lib/components/GameInfoPanel.svelte';
    import PawnReplaceModal from '#lib/components/PawnReplaceModal.svelte';
    import VictoryOverlay from '#lib/components/VictoryOverlay.svelte';
    import CaptureAnimation from '#lib/components/CaptureAnimation.svelte';
    import { TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import type { GameRecord, CSCState, PieceType, Piece, Player } from '#lib/game/types.js';
    import { chooseAiMove, chooseAiPawnReplace } from '#lib/game/ai/index.js';
    import { applyMove, applyDrop, applyPawnReplace } from '#lib/game/logic/gameState.js';
    import type { NormalMove, GameMove } from '#lib/game/logic/moves.js';
    import type { DropMove } from '#lib/game/logic/drops.js';
    import { legalCastleMoves } from '#lib/game/logic/castling.js';
    import type { CastleMove } from '#lib/game/logic/castling.js';
    import { BOARD_ROWS } from '#lib/game/constants.js';

    const storage = createClientStorage({ prefix: 'csc_' });

    let phase = $state<'loading' | 'waiting' | 'playing' | 'completed' | 'error'>('loading');
    let game = $state<GameRecord | null>(null);
    let gameState = $state<CSCState | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let aiBusy = $state(false);
    let joining = $state(false);
    let joinError = $state<string | null>(null);
    let pendingDropPiece = $state<PieceType | null>(null);
    let lastMove = $state<{ from?: [number, number]; to: [number, number] } | null>(null);
    let pendingAiFrom = $state<[number, number] | null>(null);
    let pendingAiAnim = $state<{ from: [number, number]; to: [number, number] } | null>(null);
    let showVictoryOverlay = $state(false);
    let showInstructions = $state(false);
    let showResignConfirm = $state(false);
    let rematchBusy = $state(false);
    let rematchError = $state<string | null>(null);
    let rematchArriveSentForGameId = $state<string | null>(null);

    const myPlayerName = $derived(
        game && mySlotIndex !== null
            ? game.players.find(p => p.slotIndex === mySlotIndex)?.name
            : (storage.loadPlayerName() ?? undefined)
    );

    // Element refs for capture animation coordinate calculation
    let boardContainerEl = $state<HTMLElement | undefined>(undefined);
    let boardSqSize = $state(52);
    let boardAreaWidth = $state(0);
    let whitePoolEl = $state<HTMLElement | undefined>(undefined);
    let blackPoolEl = $state<HTMLElement | undefined>(undefined);

    interface CaptureAnimState {
        piece: Piece;
        startX: number;
        startY: number;
        endX: number;
        endY: number;
    }
    let captureAnim = $state<CaptureAnimState | null>(null);

    const gameId = $derived(page.params.gameId as string);

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        if (phase === 'waiting') return 'waiting';
        if (phase === 'playing' || phase === 'completed') return 'playing';
        return 'none';
    }

    function handleWsGameUpdate(raw: CSCState & { status?: string; rematchGameId?: string }) {
        if (raw && typeof raw === 'object' && 'board' in raw) {
            const { status: _s, rematchGameId, ...gs } = raw as CSCState & {
                status?: string;
                rematchGameId?: string;
            };
            if (rematchGameId && game) {
                game = { ...game, rematchGameId };
            }
            const newState = gs as CSCState;
            if (gameState) {
                lastMove = diffBoardsForLastMove(gameState.board, newState.board);
            }
            gameState = newState;
            if (phase === 'playing' && newState.phase === 'completed') {
                phase = 'completed';
                if (game) game = { ...game, status: 'COMPLETED', gameState: newState };
                showVictoryOverlay = true;
                audioSystem.playSound(SOUNDS.VICTORY);
            }
        }
    }

    useWaitingRoomSync<CSCState & { status?: string }>({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (mySlotIndex !== null ? String(mySlotIndex) : undefined),
        enabled: () => phase === 'playing' || phase === 'completed',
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

    const slotLabel = (idx: number) => (idx === 0 ? 'White' : 'Black');

    function getSlotInfo(slotIndex: number) {
        if (!game) return { type: 'disabled' as const, name: '', canJoin: false, color: '#6b7280' };
        const p = game.players.find(x => x.slotIndex === slotIndex);
        if (!p?.name)
            return { type: 'open' as const, name: 'Empty', canJoin: false, color: '#10b981', isCurrentPlayer: false };
        if (p.isAI)
            return {
                type: 'ai' as const,
                name: p.name,
                canJoin: false,
                color: p.color,
                isCurrentPlayer: mySlotIndex === slotIndex
            };
        if (slotIndex === (game.hostSlotIndex ?? 0))
            return {
                type: 'creator' as const,
                name: p.name,
                canJoin: false,
                color: p.color,
                isCurrentPlayer: mySlotIndex === slotIndex
            };
        return {
            type: 'taken' as const,
            name: p.name,
            canJoin: false,
            color: p.color,
            isCurrentPlayer: mySlotIndex === slotIndex
        };
    }

    function diffBoardsForLastMove(
        oldBoard: (Piece | null)[][],
        newBoard: (Piece | null)[][]
    ): { from?: [number, number]; to: [number, number] } | null {
        const froms: [number, number][] = [];
        const tos: [number, number][] = [];
        for (let r = 0; r < oldBoard.length; r++) {
            for (let c = 0; c < oldBoard[r].length; c++) {
                const o = oldBoard[r][c];
                const n = newBoard[r][c];
                if (o && !n) {
                    froms.push([r, c]);
                } else if (n && (!o || o.player !== n.player)) {
                    tos.push([r, c]);
                }
            }
        }
        if (tos.length === 0) return null;
        // For castling multiple squares change; prefer the king's destination.
        if (tos.length > 1) {
            const kingToIdx = tos.findIndex(([r, c]) => newBoard[r][c]?.type === 'king');
            const kingFromIdx = froms.findIndex(([r, c]) => oldBoard[r][c]?.type === 'king');
            if (kingToIdx >= 0) {
                return {
                    from: kingFromIdx >= 0 ? froms[kingFromIdx] : froms[0],
                    to: tos[kingToIdx]
                };
            }
        }
        return { from: froms[0], to: tos[0] };
    }

    function afterMoveResult(res: { gameState: CSCState; status: string }) {
        gameState = res.gameState;
        if (res.status === 'COMPLETED' && game) {
            game = { ...game, status: 'COMPLETED', gameState: res.gameState };
            phase = 'completed';
            showVictoryOverlay = true;
            audioSystem.playSound(SOUNDS.VICTORY);
        }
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

            if (data.status === 'PENDING') {
                game = data;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'waiting';
                return;
            }
            if (data.status === 'ACTIVE') {
                game = data;
                gameState = data.gameState;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'playing';
                return;
            }
            if (data.status === 'COMPLETED') {
                game = data;
                gameState = data.gameState;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'completed';
                return;
            }
            if (!silent) {
                phase = 'error';
                error = `Unexpected status: ${data.status}`;
            }
        } catch (e) {
            if (!silent) {
                phase = 'error';
                error = e instanceof Error ? e.message : 'Failed to load game';
            }
        }
    }

    function persistSeatForRematch(rematchId: string) {
        const seat = mySlotIndex !== null ? game?.players.find(p => p.slotIndex === mySlotIndex) : undefined;
        if (seat?.name.trim()) {
            storage.saveGameCreator(rematchId, {
                playerId: String(seat.slotIndex),
                playerSlotIndex: seat.slotIndex,
                playerName: seat.name
            });
            storage.savePlayerName(seat.name);
        }
    }

    async function enterRematchGame(rematchId: string) {
        persistSeatForRematch(rematchId);
        rematchError = null;
        await goto(playPath(rematchId));
        rematchArriveSentForGameId = null;
        await loadGame();
    }

    async function handleRematch() {
        if (!game || mySlotIndex === null || rematchBusy) return;
        rematchBusy = true;
        rematchError = null;
        try {
            const result = await new GameApiClient(gameId).rematch(mySlotIndex);
            game = { ...game, rematchGameId: result.rematchGameId };
            await enterRematchGame(result.rematchGameId);
        } catch (e) {
            rematchError = e instanceof Error ? e.message : 'Failed to start rematch';
        } finally {
            rematchBusy = false;
        }
    }

    async function handleJoinRematch() {
        if (!game?.rematchGameId) {
            rematchError = 'Rematch is not ready yet';
            return;
        }
        await handleRematch();
    }

    async function announceRematchArrival(slot: number) {
        try {
            const result = await new GameApiClient(gameId).arrive(slot);
            if (result.game) {
                game = result.game;
                if (result.game.status === 'ACTIVE' || result.started) {
                    gameState = result.game.gameState;
                    phase = 'playing';
                }
            }
        } catch {
            rematchArriveSentForGameId = null;
            await loadGame({ silent: true });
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

    function triggerCaptureAnimation(capturedPiece: Piece, captureSquare: [number, number], capturingPlayer: Player) {
        if (!boardContainerEl) return;
        const boardRect = boardContainerEl.getBoundingClientRect();
        const flipBoard = mySlotIndex === 0;
        const dr = flipBoard ? BOARD_ROWS - 1 - captureSquare[0] : captureSquare[0];
        const dc = captureSquare[1];
        const startX = boardRect.left + dc * boardSqSize + boardSqSize / 2;
        const startY = boardRect.top + dr * boardSqSize + boardSqSize / 2;

        const poolEl = capturingPlayer === 0 ? whitePoolEl : blackPoolEl;
        if (!poolEl) return;
        const poolRect = poolEl.getBoundingClientRect();
        const endX = poolRect.left + poolRect.width / 2;
        const endY = poolRect.top + poolRect.height / 2;

        captureAnim = { piece: capturedPiece, startX, startY, endX, endY };
    }

    async function handleMove(from: [number, number], to: [number, number]) {
        if (!game || mySlotIndex === null || !gameState) return;
        error = null;
        pendingDropPiece = null;
        lastMove = { from, to };

        const capturedPiece = gameState.board[to[0]][to[1]];
        const isCapture = capturedPiece !== null;

        audioSystem.unlockFromUserGesture();
        audioSystem.playSound(isCapture ? SOUNDS.CAPTURE : SOUNDS.MOVE);

        if (isCapture && capturedPiece) {
            triggerCaptureAnimation(capturedPiece, to, mySlotIndex as Player);
        }

        // Optimistic update: apply move locally so the board responds instantly
        const prevState = gameState;
        try {
            gameState = applyMove(gameState, { type: 'move', from, to });
        } catch {
            // If local apply fails for any reason, keep previous state
        }

        try {
            const api = new GameApiClient(gameId);
            const res = await api.move(from, to, mySlotIndex);
            afterMoveResult(res);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Invalid move';
            gameState = prevState;
        }
    }

    async function handleCastle(side: 'kingside' | 'queenside') {
        if (!game || mySlotIndex === null || !gameState) return;
        error = null;
        pendingDropPiece = null;
        audioSystem.unlockFromUserGesture();
        audioSystem.playSound(SOUNDS.CASTLE);

        const prevState = gameState;
        try {
            const castleMove = legalCastleMoves(gameState).find(m => m.side === side);
            if (castleMove) {
                lastMove = { from: castleMove.from, to: castleMove.to };
                gameState = applyMove(gameState, castleMove);
            }
        } catch {
            // keep previous state if local apply fails
        }

        try {
            const api = new GameApiClient(gameId);
            const res = await api.castle(side, mySlotIndex);
            afterMoveResult(res);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Castling failed';
            gameState = prevState;
        }
    }

    async function handleDrop(pieceType: PieceType, to: [number, number]) {
        if (!game || mySlotIndex === null || !gameState) return;
        error = null;
        pendingDropPiece = null;
        lastMove = { to };
        audioSystem.unlockFromUserGesture();
        audioSystem.playSound(SOUNDS.DROP);

        const prevState = gameState;
        try {
            gameState = applyDrop(gameState, { type: 'drop', pieceType, to });
        } catch {
            // keep previous state if local apply fails
        }

        try {
            const api = new GameApiClient(gameId);
            const res = await api.drop(pieceType, to, mySlotIndex);
            afterMoveResult(res);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Invalid drop';
            gameState = prevState;
        }
    }

    async function handlePawnReplace(pieceType: PieceType) {
        if (!game || mySlotIndex === null || !gameState) return;
        error = null;
        try {
            const api = new GameApiClient(gameId);
            const res = await api.pawnReplace(pieceType, mySlotIndex);
            afterMoveResult(res);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Replacement failed';
        }
    }

    function handleSelectDropPiece(type: PieceType | null) {
        pendingDropPiece = type;
    }

    function requestResign() {
        showResignConfirm = true;
    }

    async function confirmResign() {
        showResignConfirm = false;
        if (!game || mySlotIndex === null) return;
        error = null;
        try {
            const api = new GameApiClient(gameId);
            const res = await api.resign(mySlotIndex);
            afterMoveResult(res);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Resign failed';
        }
    }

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
            await loadGame({ silent: true });
        } catch (e) {
            joinError = e instanceof Error ? e.message : 'Failed to join game';
        } finally {
            joining = false;
        }
    }

    // AI loop
    $effect(() => {
        const g = game;
        const gs = gameState;
        const ph = phase;
        if (!g || !gs || g.status !== 'ACTIVE' || ph !== 'playing') return;
        if (gs.phase !== 'playing' && gs.phase !== 'pawn_replace') return;

        const actor = gs.currentPlayer;
        const pl = g.players.find(p => p.slotIndex === actor);
        if (!pl?.isAI || !pl.aiDifficulty) return;
        if (aiBusy) return;

        aiBusy = true;
        void (async () => {
            try {
                await new Promise(r => setTimeout(r, 350));
                const gs2 = gameState;
                const g2 = game;
                if (!gs2 || !g2 || g2.status !== 'ACTIVE' || phase !== 'playing') return;
                if (gs2.currentPlayer !== actor) return;

                const api = new GameApiClient(gameId);

                // Handle pawn promotion: AI picks highest-value promotable piece.
                if (gs2.phase === 'pawn_replace') {
                    const chosenType = chooseAiPawnReplace(gs2);
                    audioSystem.playSound(SOUNDS.DROP);
                    const res = await api.pawnReplace(chosenType, actor);
                    afterMoveResult(res);
                    return;
                }

                const move = chooseAiMove(gs2, pl.aiDifficulty!);
                if (!move) return;

                // Glow the source square before executing so the player sees what's moving.
                if (move.type === 'move') {
                    pendingAiFrom = (move as NormalMove).from;
                } else if (move.type === 'castle') {
                    // Find the king on the board.
                    outer: for (let r = 0; r < gs2.board.length; r++) {
                        for (let c = 0; c < gs2.board[r].length; c++) {
                            const p = gs2.board[r][c];
                            if (p?.type === 'king' && p.player === actor) {
                                pendingAiFrom = [r, c];
                                break outer;
                            }
                        }
                    }
                }
                await new Promise(r => setTimeout(r, 700));
                pendingAiFrom = null;

                // Animate the piece flying from source to destination.
                // Keep pendingAiAnim until after the board updates — clearing it first
                // snaps the piece back to the source square for a frame.
                if (move.type === 'move') {
                    const m = move as NormalMove;
                    pendingAiAnim = { from: m.from, to: m.to };
                } else if (move.type === 'castle') {
                    const m = move as CastleMove;
                    pendingAiAnim = { from: m.from, to: m.to };
                }
                if (pendingAiAnim) {
                    await new Promise(r => setTimeout(r, 420));
                }

                if (move.type === 'drop') {
                    const dropTo = (move as DropMove).to;
                    audioSystem.playSound(SOUNDS.DROP);
                    const res = await api.drop((move as DropMove).pieceType, dropTo, actor);
                    afterMoveResult(res);
                    lastMove = { to: dropTo };
                } else if (move.type === 'castle') {
                    const cm = move as CastleMove;
                    audioSystem.playSound(SOUNDS.CASTLE);
                    const res = await api.castle(cm.side, actor);
                    afterMoveResult(res);
                    lastMove = { from: cm.from, to: cm.to };
                } else {
                    const m = move as NormalMove;
                    const capturedPiece = gs2.board[m.to[0]][m.to[1]];
                    const isCapture = capturedPiece !== null;
                    audioSystem.playSound(isCapture ? SOUNDS.CAPTURE : SOUNDS.MOVE);
                    const res = await api.move(m.from, m.to, actor);
                    afterMoveResult(res);
                    lastMove = { from: m.from, to: m.to };
                    if (isCapture && capturedPiece) {
                        triggerCaptureAnimation(capturedPiece, m.to, actor as Player);
                    }
                }
            } catch (e) {
                error = e instanceof Error ? e.message : 'AI move failed';
            } finally {
                pendingAiAnim = null;
                aiBusy = false;
            }
        })();
    });

    onMount(() => {
        loadGame();
        audioSystem.enable();
    });

    const isMyTurn = $derived(
        mySlotIndex !== null &&
            gameState !== null &&
            gameState.currentPlayer === mySlotIndex &&
            gameState.phase === 'playing'
    );

    const showPawnReplaceModal = $derived(
        mySlotIndex !== null &&
            gameState !== null &&
            gameState.phase === 'pawn_replace' &&
            gameState.currentPlayer === mySlotIndex
    );
</script>

{#if captureAnim}
    <CaptureAnimation
        piece={captureAnim.piece}
        startX={captureAnim.startX}
        startY={captureAnim.startY}
        endX={captureAnim.endX}
        endY={captureAnim.endY}
        onDone={() => (captureAnim = null)}
    />
{/if}

{#if showInstructions}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Capablanca Shogi Chess"
        userName={myPlayerName}
        version={VERSION}
        oncomplete={() => (showInstructions = false)}
        onclose={() => (showInstructions = false)}
    />
{/if}

<ConfirmationModal
    isOpen={showResignConfirm}
    title="Resign?"
    message="Are you sure you want to resign? Your opponent will win the game."
    confirmText="Resign"
    variant="danger"
    onconfirm={confirmResign}
    oncancel={() => (showResignConfirm = false)}
/>

{#if showVictoryOverlay && gameState && gameState.winner !== null && game}
    {@const w = gameState.winner}
    {@const winnerPlayer = typeof w === 'number' ? (game.players.find(p => p.slotIndex === w) ?? null) : null}
    <VictoryOverlay
        winner={w}
        winnerName={winnerPlayer?.name ?? ''}
        ondismiss={() => (showVictoryOverlay = false)}
        onplayagain={() => {
            showVictoryOverlay = false;
            void (game?.rematchGameId ? handleJoinRematch() : handleRematch());
        }}
    />
{/if}

{#if showPawnReplaceModal && gameState && mySlotIndex !== null}
    <PawnReplaceModal player={mySlotIndex as 0 | 1} onChoose={handlePawnReplace} />
{/if}

{#if phase === 'loading'}
    <div class="game-page">
        <LoadingState loading={true} loadingText="Loading game..." />
    </div>
{:else if phase === 'error'}
    <div class="game-page">
        <p class="error">{error}</p>
        <Button variant="secondary" onclick={() => goto(LOBBY_HOME_PATH)}>Back to lobby</Button>
    </div>
{:else if phase === 'waiting' && game}
    <CapablancaWaitingRoom
        {gameId}
        initialGame={game}
        onGameStarted={() => void loadGame({ silent: true })}
        onGameLeft={() => void goto(LOBBY_HOME_PATH)}
    />
{:else if (phase === 'playing' || phase === 'completed') && game && gameState}
    <div class="game-page" data-testid="game-interface">
        {#if error}
            <p class="error-banner">{error}</p>
        {/if}

        <div class="game-layout">
            <div class="play-area">
                <!-- Black capture pool (opponent pieces, black's hand at top) -->
                <div class="pools-row">
                    <CapturePool
                        captures={gameState.captures[1]}
                        player={1}
                        label="Black's hand"
                        isMyPool={mySlotIndex === 1 && phase === 'playing'}
                        myTurn={isMyTurn && mySlotIndex === 1}
                        selectedPiece={mySlotIndex === 1 ? pendingDropPiece : null}
                        bind:poolEl={blackPoolEl}
                        onSelectPiece={mySlotIndex === 1 ? handleSelectDropPiece : undefined}
                    />
                    <CapturePool
                        captures={gameState.captures[0]}
                        player={0}
                        label="White's hand"
                        isMyPool={mySlotIndex === 0 && phase === 'playing'}
                        myTurn={isMyTurn && mySlotIndex === 0}
                        selectedPiece={mySlotIndex === 0 ? pendingDropPiece : null}
                        bind:poolEl={whitePoolEl}
                        onSelectPiece={mySlotIndex === 0 ? handleSelectDropPiece : undefined}
                    />
                </div>

                <div class="board-area" bind:clientWidth={boardAreaWidth}>
                    <Board
                        cscState={gameState}
                        mySlot={mySlotIndex}
                        disabled={phase === 'completed'}
                        {pendingDropPiece}
                        {lastMove}
                        {pendingAiFrom}
                        {pendingAiAnim}
                        availableWidth={boardAreaWidth}
                        bind:boardContainerEl
                        bind:currentSqSize={boardSqSize}
                        onMove={handleMove}
                        onCastle={handleCastle}
                        onDrop={handleDrop}
                    />
                    {#if aiBusy}
                        <div
                            class="ai-thinking"
                            role="status"
                            aria-live="polite"
                            aria-busy="true"
                            data-testid="ai-thinking"
                        >
                            <Spinner size="sm" color="blue" />
                            <span class="ai-thinking-label">AI is thinking…</span>
                        </div>
                    {/if}
                </div>
            </div>

            <div class="side-panel">
                <GameInfoPanel
                    {gameState}
                    players={game.players}
                    {mySlotIndex}
                    isConnected={wsConnected}
                    onShowInstructions={() => (showInstructions = true)}
                    onResign={mySlotIndex !== null ? requestResign : undefined}
                    onLeave={() => goto('/')}
                />
                {#if phase === 'completed' && mySlotIndex !== null}
                    <RematchActions
                        hasRematch={!!game.rematchGameId}
                        {rematchBusy}
                        {rematchError}
                        onRematch={handleRematch}
                        onJoinRematch={game.rematchGameId ? handleJoinRematch : undefined}
                    />
                {/if}
            </div>
        </div>
    </div>
{:else}
    <div class="game-page">
        <LoadingState loading={true} loadingText="Loading..." />
    </div>
{/if}

<style>
    .game-page {
        min-height: 100dvh;
        padding: calc(0.75rem + env(safe-area-inset-top, 0px))
            calc(1rem + env(safe-area-inset-right, 0px))
            calc(0.75rem + env(safe-area-inset-bottom, 0px))
            calc(1rem + env(safe-area-inset-left, 0px));
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        box-sizing: border-box;
    }

    .game-layout {
        display: flex;
        flex-direction: row;
        gap: 1rem;
        width: 100%;
        align-items: flex-start;
        justify-content: center;
    }

    .play-area {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.75rem;
        flex: 1;
        min-width: 0;
    }

    .side-panel {
        width: 280px;
        flex-shrink: 0;
        order: -1;
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid #374151;
        border-radius: 8px;
    }

    /* Stack side panel under the board through iPad portrait so the 10-wide board keeps full width. */
    @media (max-width: 1024px) {
        .game-layout {
            flex-direction: column;
            /* row mode's align-items:flex-start would otherwise shrink-wrap children to their
               content width instead of the viewport's actual width once stacked vertically. */
            align-items: stretch;
        }

        .side-panel {
            order: 0;
            width: 100%;
        }
    }

    .pools-row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        justify-content: center;
        width: 100%;
        max-width: 680px;
    }

    .pools-row > :global(*) {
        flex: 1;
        min-width: 140px;
        max-width: 320px;
    }

    .board-area {
        width: 100%;
        max-width: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
        overflow-x: auto;
        -webkit-overflow-scrolling: touch;
    }

    .ai-thinking {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        padding: 0.4rem 0.65rem;
        border-radius: 6px;
        background: rgba(30, 41, 59, 0.55);
        border: 1px solid rgba(51, 65, 85, 0.85);
    }

    .ai-thinking :global(.loading-container) {
        gap: 0;
    }

    .ai-thinking-label {
        font-size: 0.82rem;
        font-weight: 600;
        color: #cbd5e1;
        white-space: nowrap;
    }

    .error {
        color: #f87171;
        margin: 0;
    }

    .error-banner {
        color: #fca5a5;
        margin: 0;
        font-size: 0.9rem;
    }

    .slots {
        display: flex;
        gap: 1rem;
        flex-wrap: wrap;
        justify-content: center;
    }
</style>

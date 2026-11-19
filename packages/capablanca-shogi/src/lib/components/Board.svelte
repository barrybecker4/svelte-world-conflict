<script lang="ts">
    import type { CSCState, Player, PieceType } from '#lib/game/types.js';
    import { targetSquaresFrom } from '#lib/game/logic/moves.js';
    import { legalDropSquares, allLegalDropMoves } from '#lib/game/logic/drops.js';
    import { legalCastleMoves } from '#lib/game/logic/castling.js';
    import { BOARD_ROWS, BOARD_COLS, FILE_LABELS, RANK_LABELS } from '#lib/game/constants.js';
    import Square from './Square.svelte';
    import PieceIcon from './PieceIcon.svelte';

    interface Props {
        cscState: CSCState;
        mySlot: number | null;
        disabled?: boolean;
        pendingDropPiece?: PieceType | null;
        lastMove?: { from?: [number, number]; to: [number, number] } | null;
        pendingAiFrom?: [number, number] | null;
        pendingAiAnim?: { from: [number, number]; to: [number, number] } | null;
        boardContainerEl?: HTMLElement;
        currentSqSize?: number;
        /** Actual available width (px) of the board's container, e.g. from bind:clientWidth on a wrapper. Falls back to the full window width when omitted. */
        availableWidth?: number;
        onMove?: (from: [number, number], to: [number, number]) => void;
        onCastle?: (side: 'kingside' | 'queenside') => void;
        onDrop?: (pieceType: PieceType, to: [number, number]) => void;
        onPawnReplaceSquareSelect?: (row: number, col: number) => void;
    }

    let {
        cscState,
        mySlot,
        disabled = false,
        pendingDropPiece = null,
        lastMove = null,
        pendingAiFrom = null,
        pendingAiAnim = null,
        boardContainerEl = $bindable<HTMLElement | undefined>(undefined),
        currentSqSize = $bindable(52),
        availableWidth = undefined,
        onMove,
        onCastle,
        onDrop,
        onPawnReplaceSquareSelect
    }: Props = $props();

    $effect(() => {
        currentSqSize = sqSize;
    });

    let selectedSq: [number, number] | null = $state(null);
    let dragSource: [number, number] | null = $state(null);
    let sqSize = $state(52);

    /** Whether it's currently my turn */
    const myTurn = $derived(
        !disabled &&
            mySlot !== null &&
            cscState.currentPlayer === mySlot &&
            (cscState.phase === 'playing' || cscState.phase === 'pawn_replace')
    );

    function computeTargetSet(sq: [number, number] | null, turn: boolean, gs: CSCState): Set<string> {
        if (!sq || !turn || gs.phase !== 'playing') return new Set<string>();
        const [r, c] = sq;
        const targets = targetSquaresFrom(gs, r, c);
        const piece = gs.board[r][c];
        if (piece?.type === 'king') {
            legalCastleMoves(gs).forEach(m => targets.push(m.to));
        }
        return new Set(targets.map(([tr, tc]) => `${tr},${tc}`));
    }

    function computeDropTargetSet(dropPiece: PieceType | null, turn: boolean, gs: CSCState): Set<string> {
        if (!dropPiece || !turn || gs.phase !== 'playing') return new Set<string>();
        return new Set(legalDropSquares(gs, dropPiece).map(([r, c]) => `${r},${c}`));
    }

    /** Legal target squares for selected piece */
    const targetSet = $derived(computeTargetSet(selectedSq, myTurn, cscState));

    /** Legal drop squares for pending drop piece */
    const dropTargetSet = $derived(computeDropTargetSet(pendingDropPiece, myTurn, cscState));

    /** Width of the rank-labels strip beside the board (must match the .rank-labels CSS width). */
    const RANK_LABELS_WIDTH = 20;
    /** Minimum tappable square size on phones; board may scroll horizontally when needed. */
    const MIN_SQUARE_PX = 40;
    /** Approximate chrome above/below the board (pools, padding, labels). */
    const HEIGHT_CHROME_PX = 220;

    function squareSize(): number {
        if (typeof window === 'undefined') return 52;
        // Prefer the board's actual container width (accounts for sidebars etc); fall back to
        // the full window width if the caller hasn't measured a container yet.
        const widthBasis =
            availableWidth && availableWidth > 0 ? availableWidth - RANK_LABELS_WIDTH - 4 : window.innerWidth - 32;
        const heightBudget = Math.max(MIN_SQUARE_PX * BOARD_ROWS, window.innerHeight - HEIGHT_CHROME_PX);
        const fromWidth = widthBasis / BOARD_COLS;
        const fromHeight = heightBudget / BOARD_ROWS;
        return Math.max(MIN_SQUARE_PX, Math.floor(Math.min(fromWidth, fromHeight)));
    }

    $effect(() => {
        // Track availableWidth so sizing updates when the board area is measured/resized.
        void availableWidth;
        sqSize = squareSize();
        const handler = () => {
            sqSize = squareSize();
        };
        window.addEventListener('resize', handler);
        return () => window.removeEventListener('resize', handler);
    });

    function isLastMoveSq(row: number, col: number): boolean {
        if (!lastMove) return false;
        return (
            (lastMove.from !== undefined && lastMove.from[0] === row && lastMove.from[1] === col) ||
            (lastMove.to[0] === row && lastMove.to[1] === col)
        );
    }

    function handleDragStart(row: number, col: number, e: DragEvent) {
        if (!myTurn) {
            e.preventDefault();
            return;
        }
        const piece = cscState.board[row][col];
        if (!piece || piece.player !== cscState.currentPlayer) {
            e.preventDefault();
            return;
        }
        e.dataTransfer?.setData('text/plain', `${row},${col}`);
        dragSource = [row, col];
        selectedSq = [row, col];
    }

    function handleDragOver(row: number, col: number, e: DragEvent) {
        if (!dragSource && !pendingDropPiece) return;
        const sqKey = `${row},${col}`;
        if (targetSet.has(sqKey) || dropTargetSet.has(sqKey)) {
            e.preventDefault();
        }
    }

    function handleDragDrop(row: number, col: number, e: DragEvent) {
        e.preventDefault();
        const sqKey = `${row},${col}`;

        if (pendingDropPiece && dropTargetSet.has(sqKey)) {
            onDrop?.(pendingDropPiece, [row, col]);
            dragSource = null;
            selectedSq = null;
            return;
        }

        if (!dragSource) return;
        const [sr, sc] = dragSource;
        dragSource = null;

        if (!targetSet.has(sqKey)) {
            selectedSq = null;
            return;
        }

        const piece = cscState.board[sr][sc];
        if (piece?.type === 'king') {
            const castles = legalCastleMoves(cscState);
            const castleMove = castles.find(m => m.to[0] === row && m.to[1] === col);
            if (castleMove) {
                onCastle?.(castleMove.side);
                selectedSq = null;
                return;
            }
        }
        onMove?.([sr, sc], [row, col]);
        selectedSq = null;
    }

    function handleDragEnd() {
        dragSource = null;
    }

    function handleSquareClick(row: number, col: number) {
        if (!myTurn) return;
        const sqKey = `${row},${col}`;

        // Pawn replace phase: clicking triggers modal (handled in parent)
        if (cscState.phase === 'pawn_replace') {
            onPawnReplaceSquareSelect?.(row, col);
            return;
        }

        // Drop mode
        if (pendingDropPiece) {
            if (dropTargetSet.has(sqKey)) {
                onDrop?.(pendingDropPiece, [row, col]);
                selectedSq = null;
            }
            return;
        }

        if (selectedSq) {
            const [sr, sc] = selectedSq;
            const piece = cscState.board[sr][sc];

            if (targetSet.has(sqKey)) {
                if (piece?.type === 'king') {
                    const castles = legalCastleMoves(cscState);
                    const castleMove = castles.find(m => m.to[0] === row && m.to[1] === col);
                    if (castleMove) {
                        onCastle?.(castleMove.side);
                        selectedSq = null;
                        return;
                    }
                }
                onMove?.([sr, sc], [row, col]);
                selectedSq = null;
                return;
            }
        }

        // Select own piece
        const clickedPiece = cscState.board[row][col];
        if (clickedPiece && clickedPiece.player === cscState.currentPlayer) {
            selectedSq = [row, col];
        } else {
            selectedSq = null;
        }
    }

    // Flip board for white so the human player's pieces are always at the bottom.
    // row 0 = White back rank; without flip it renders at the top, so we reverse for White.
    // Black's back rank is row 7, which renders at the bottom without flipping — correct already.
    const flipBoard = $derived(mySlot === 0);

    function displayRows(): number[] {
        const rows = Array.from({ length: BOARD_ROWS }, (_, i) => i);
        return flipBoard ? rows.reverse() : rows;
    }

    // Files always read a→j left to right for both seats; only ranks flip with the board.
    function displayCols(): number[] {
        return Array.from({ length: BOARD_COLS }, (_, i) => i);
    }

    const boardWidth = $derived(sqSize * BOARD_COLS);
    const rankLabel = (row: number) => RANK_LABELS[row];
    const fileLabel = (col: number) => FILE_LABELS[col];

    // Flying piece animation
    const flyingPiece = $derived(pendingAiAnim ? cscState.board[pendingAiAnim.from[0]][pendingAiAnim.from[1]] : null);
    let animAtDest = $state(false);

    $effect(() => {
        if (!pendingAiAnim) {
            animAtDest = false;
            return;
        }
        animAtDest = false;
        let cancelled = false;
        const id = requestAnimationFrame(() => {
            if (cancelled) return;
            requestAnimationFrame(() => {
                if (cancelled) return;
                animAtDest = true;
            });
        });
        return () => {
            cancelled = true;
            cancelAnimationFrame(id);
        };
    });

    function squarePixelPos(row: number, col: number): { x: number; y: number } {
        const dr = flipBoard ? BOARD_ROWS - 1 - row : row;
        return { x: col * sqSize, y: dr * sqSize };
    }
</script>

<div class="board-wrap">
    <div class="board-row">
        <div class="board-container" bind:this={boardContainerEl}>
            <div class="board" style="grid-template-columns: repeat({BOARD_COLS}, {sqSize}px);">
                {#each displayRows() as row}
                    {#each displayCols() as col}
                        {@const piece = cscState.board[row][col]}
                        {@const sqKey = `${row},${col}`}
                        {@const light = (row + col) % 2 === 0}
                        {@const isSelected = selectedSq ? selectedSq[0] === row && selectedSq[1] === col : false}
                        {@const isPendingPawn = cscState.pendingPawnSquare
                            ? cscState.pendingPawnSquare[0] === row && cscState.pendingPawnSquare[1] === col
                            : false}
                        {@const isAnimSource = pendingAiAnim
                            ? pendingAiAnim.from[0] === row && pendingAiAnim.from[1] === col
                            : false}
                        <Square
                            piece={isAnimSource ? null : piece}
                            isLight={light}
                            {isSelected}
                            isTarget={targetSet.has(sqKey)}
                            isDropTarget={dropTargetSet.has(sqKey)}
                            isLastMove={isLastMoveSq(row, col)}
                            {isPendingPawn}
                            isPendingAiFrom={pendingAiFrom
                                ? pendingAiFrom[0] === row && pendingAiFrom[1] === col
                                : false}
                            squareSize={sqSize}
                            draggable={myTurn && !!piece && piece.player === cscState.currentPlayer}
                            onclick={() => handleSquareClick(row, col)}
                            ondragstart={e => handleDragStart(row, col, e)}
                            ondragover={e => handleDragOver(row, col, e)}
                            ondrop={e => handleDragDrop(row, col, e)}
                            ondragend={handleDragEnd}
                        />
                    {/each}
                {/each}
            </div>

            {#if pendingAiAnim && flyingPiece}
                {@const fromPos = squarePixelPos(pendingAiAnim.from[0], pendingAiAnim.from[1])}
                {@const toPos = squarePixelPos(pendingAiAnim.to[0], pendingAiAnim.to[1])}
                {@const dx = animAtDest ? toPos.x - fromPos.x : 0}
                {@const dy = animAtDest ? toPos.y - fromPos.y : 0}
                <div
                    class="flying-piece"
                    style="left: {fromPos.x}px; top: {fromPos.y}px; width: {sqSize}px; height: {sqSize}px; transform: translate({dx}px, {dy}px);"
                >
                    <PieceIcon type={flyingPiece.type} player={flyingPiece.player} size={sqSize * 0.92} />
                </div>
            {/if}
        </div>

        <!-- Rank labels (right side, in normal flow) -->
        <div class="rank-labels" style="height: {sqSize * BOARD_ROWS}px;">
            {#each displayRows() as row}
                <span class="label" style="height: {sqSize}px;">{rankLabel(row)}</span>
            {/each}
        </div>
    </div>

    <!-- File labels -->
    <div class="file-labels" style="width: {boardWidth}px;">
        {#each displayCols() as col}
            <span class="label" style="width: {sqSize}px;">{fileLabel(col)}</span>
        {/each}
    </div>
</div>

<style>
    .board-wrap {
        display: inline-flex;
        flex-direction: column;
        align-items: flex-start;
    }

    .board-row {
        display: flex;
        flex-direction: row;
        align-items: flex-start;
    }

    .board-container {
        position: relative;
        flex-shrink: 0;
    }

    .board {
        display: grid;
        border: 2px solid #475569;
        box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4);
    }

    .flying-piece {
        position: absolute;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        z-index: 10;
        transition: transform 0.38s cubic-bezier(0.4, 0, 0.2, 1);
        will-change: transform;
        filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.6));
    }

    .file-labels {
        display: flex;
        margin-top: 2px;
    }

    .rank-labels {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        width: 20px;
    }

    .label {
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 0.65rem;
        color: #94a3b8;
        user-select: none;
    }
</style>

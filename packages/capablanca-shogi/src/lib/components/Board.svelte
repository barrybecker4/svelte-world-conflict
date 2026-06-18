<script lang="ts">
    import type { CSCState, Player, PieceType } from '$lib/game/types';
    import { targetSquaresFrom } from '$lib/game/logic/moves';
    import { legalDropSquares, allLegalDropMoves } from '$lib/game/logic/drops';
    import { legalCastleMoves } from '$lib/game/logic/castling';
    import { BOARD_ROWS, BOARD_COLS, FILE_LABELS, RANK_LABELS } from '$lib/game/constants';
    import Square from './Square.svelte';

    interface Props {
        cscState: CSCState;
        mySlot: number | null;
        disabled?: boolean;
        pendingDropPiece?: PieceType | null;
        lastMove?: { from: [number, number]; to: [number, number] } | null;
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
        onMove,
        onCastle,
        onDrop,
        onPawnReplaceSquareSelect
    }: Props = $props();

    let selectedSq: [number, number] | null = $state(null);
    let sqSize = $state(52);

    /** Whether it's currently my turn */
    const myTurn = $derived(
        !disabled &&
        mySlot !== null &&
        cscState.currentPlayer === mySlot &&
        (cscState.phase === 'playing' || cscState.phase === 'pawn_replace')
    );

    function computeTargetSet(
        sq: [number, number] | null,
        turn: boolean,
        gs: CSCState
    ): Set<string> {
        if (!sq || !turn || gs.phase !== 'playing') return new Set<string>();
        const [r, c] = sq;
        const targets = targetSquaresFrom(gs, r, c);
        const piece = gs.board[r][c];
        if (piece?.type === 'king') {
            legalCastleMoves(gs).forEach((m) => targets.push(m.to));
        }
        return new Set(targets.map(([tr, tc]) => `${tr},${tc}`));
    }

    function computeDropTargetSet(
        dropPiece: PieceType | null,
        turn: boolean,
        gs: CSCState
    ): Set<string> {
        if (!dropPiece || !turn || gs.phase !== 'playing') return new Set<string>();
        return new Set(legalDropSquares(gs, dropPiece).map(([r, c]) => `${r},${c}`));
    }

    /** Legal target squares for selected piece */
    const targetSet = $derived(computeTargetSet(selectedSq, myTurn, cscState));

    /** Legal drop squares for pending drop piece */
    const dropTargetSet = $derived(computeDropTargetSet(pendingDropPiece, myTurn, cscState));

    function squareSize(): number {
        if (typeof window === 'undefined') return 52;
        const available = Math.min(window.innerWidth - 32, window.innerHeight - 120, 640);
        return Math.floor(available / BOARD_COLS);
    }

    $effect(() => {
        sqSize = squareSize();
        const handler = () => { sqSize = squareSize(); };
        window.addEventListener('resize', handler);
        return () => window.removeEventListener('resize', handler);
    });

    function isLastMoveSq(row: number, col: number): boolean {
        if (!lastMove) return false;
        return (
            (lastMove.from[0] === row && lastMove.from[1] === col) ||
            (lastMove.to[0] === row && lastMove.to[1] === col)
        );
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
                    const castleMove = castles.find((m) => m.to[0] === row && m.to[1] === col);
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

    // Flip board for black (when player is black, show board from black's perspective)
    const flipBoard = $derived(mySlot === 1);

    function displayRows(): number[] {
        const rows = Array.from({ length: BOARD_ROWS }, (_, i) => i);
        return flipBoard ? rows.reverse() : rows;
    }

    function displayCols(): number[] {
        const cols = Array.from({ length: BOARD_COLS }, (_, i) => i);
        return flipBoard ? cols.reverse() : cols;
    }

    const boardWidth = $derived(sqSize * BOARD_COLS);
    const rankLabel = (row: number) => flipBoard ? RANK_LABELS[row] : RANK_LABELS[row];
    const fileLabel = (col: number) => FILE_LABELS[col];
</script>

<div class="board-wrap" style="width: {boardWidth}px;">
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
                <Square
                    {piece}
                    isLight={light}
                    {isSelected}
                    isTarget={targetSet.has(sqKey)}
                    isDropTarget={dropTargetSet.has(sqKey)}
                    isLastMove={isLastMoveSq(row, col)}
                    {isPendingPawn}
                    squareSize={sqSize}
                    onclick={() => handleSquareClick(row, col)}
                />
            {/each}
        {/each}
    </div>

    <!-- File labels -->
    <div class="file-labels" style="width: {boardWidth}px;">
        {#each displayCols() as col}
            <span class="label" style="width: {sqSize}px;">{fileLabel(col)}</span>
        {/each}
    </div>

    <!-- Rank labels (right side) -->
    <div class="rank-labels" style="height: {sqSize * BOARD_ROWS}px;">
        {#each displayRows() as row}
            <span class="label" style="height: {sqSize}px;">{rankLabel(row)}</span>
        {/each}
    </div>
</div>

<style>
    .board-wrap {
        position: relative;
        display: inline-flex;
        flex-direction: column;
        align-items: flex-start;
    }

    .board {
        display: grid;
        border: 2px solid #475569;
        box-shadow: 0 4px 24px rgba(0,0,0,0.4);
    }

    .file-labels {
        display: flex;
        margin-top: 2px;
    }

    .rank-labels {
        position: absolute;
        right: -20px;
        top: 0;
        display: flex;
        flex-direction: column;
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

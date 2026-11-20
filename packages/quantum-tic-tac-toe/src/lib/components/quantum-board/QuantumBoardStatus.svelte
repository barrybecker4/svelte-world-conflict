<script lang="ts">
    import type { QuantumTTTState } from '#lib/game/types.js';
    import { slotToMark } from '#lib/game/logic/cellState.js';

    interface PlayerInfo {
        slotIndex: number;
        name: string;
    }

    interface Props {
        quantumState: QuantumTTTState;
        mySlotIndex: number;
        players?: PlayerInfo[];
        canPickSpooky: boolean;
        isChooser: boolean;
        /** True while the post-collapse settle animation plays (phase is already `playing`). */
        collapseSettling?: boolean;
    }

    let { quantumState, mySlotIndex, players, canPickSpooky, isChooser, collapseSettling = false }: Props = $props();

    const winnerMark = $derived(quantumState.winner === 0 ? 'X' : quantumState.winner === 1 ? 'O' : '');
    const winnerName = $derived(
        quantumState.winner !== null && quantumState.winner !== 'draw'
            ? (players?.find(p => p.slotIndex === quantumState.winner)?.name ?? 'Opponent')
            : ''
    );
    const isWinner = $derived(
        quantumState.winner !== null && quantumState.winner !== 'draw' && quantumState.winner === mySlotIndex
    );
    const isLoser = $derived(
        quantumState.winner !== null && quantumState.winner !== 'draw' && quantumState.winner !== mySlotIndex
    );
    const myMark = $derived(mySlotIndex === 0 || mySlotIndex === 1 ? slotToMark(mySlotIndex) : null);
    const activeMark = $derived(slotToMark(quantumState.currentPlayer));
</script>

<div class="g-status">
    {#if quantumState.winner !== null}
        <p class="result">
            {#if quantumState.winner === 'draw'}
                Draw.
            {:else if isWinner}
                You won.
            {:else if isLoser && players?.length}
                You lose. {winnerName} ({winnerMark}) wins.
            {:else}
                {winnerMark} wins.
            {/if}
        </p>
        {#if quantumState.outcomeDetail && quantumState.outcomeDetail.lines.length > 0}
            <div class="outcome-detail" role="region" aria-label="Scoring detail">
                <p class="outcome-lead">{quantumState.outcomeDetail.explanation}</p>
                <ul>
                    {#each quantumState.outcomeDetail.lines as L}
                        <li>
                            Row for {L.playerMark}: cells {L.cells.map(c => c + 1).join(', ')} — peak move
                            <strong>{L.maxMoveId}</strong>
                        </li>
                    {/each}
                </ul>
                <p class="points">
                    Points — X (slot 0): <strong>{quantumState.outcomeDetail.points[0]}</strong>, O (slot 1):
                    <strong>{quantumState.outcomeDetail.points[1]}</strong>
                </p>
            </div>
        {/if}
    {:else if collapseSettling}
        <p class="turn urgency" role="status">Resolving loop…</p>
    {:else if quantumState.phase === 'collapse_choice'}
        <p class="turn urgency">
            {#if isChooser}
                A loop formed. Choose how the linked marks settle (you lock one branch; the rest follows).
            {:else}
                Opponent is resolving the loop…
            {/if}
        </p>
    {:else if myMark}
        <p class="turn">
            You are
            {#if myMark === 'X'}
                <strong class="mark-x">X</strong>
            {:else}
                <strong class="mark-o">O</strong>
            {/if}
            {#if canPickSpooky}
                — Select two empty squares to make a linked pair.
            {:else}
                — waiting for
                {#if activeMark === 'X'}
                    <span class="mark-x">X</span>
                {:else}
                    <span class="mark-o">O</span>
                {/if}
                to move.
            {/if}
        </p>
    {:else}
        <p class="turn">
            Turn:
            {#if activeMark === 'X'}
                <span class="mark-x">X</span>
            {:else}
                <span class="mark-o">O</span>
            {/if}
        </p>
    {/if}
</div>

<style>
    .g-status {
        grid-area: status;
        width: 100%;
        max-width: var(--board-size);
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 0.75rem;
    }
    .result,
    .turn {
        margin: 0;
        font-size: 1.15rem;
        text-align: center;
    }
    .urgency {
        color: #fbbf24;
    }
    .outcome-detail {
        width: 100%;
        padding: 0.75rem 1rem;
        border-radius: 8px;
        background: #0f172a;
        border: 1px solid #334155;
        font-size: 0.95rem;
    }
    .outcome-detail ul {
        margin: 0.5rem 0;
        padding-left: 1.25rem;
    }
    .outcome-lead {
        margin: 0;
    }
    .points {
        margin: 0.5rem 0 0;
    }
    .mark-x {
        color: #dc2626;
    }
    .mark-o {
        color: #2563eb;
    }
    strong.mark-x,
    strong.mark-o {
        font-weight: 700;
    }
</style>

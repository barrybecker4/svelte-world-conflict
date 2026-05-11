<script lang="ts">
    import type { QuantumTTTState } from '$lib/game/types';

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
    }

    let { quantumState, mySlotIndex, players, canPickSpooky, isChooser }: Props = $props();

    const winnerMark = $derived(
        quantumState.winner === 0 ? 'X' : quantumState.winner === 1 ? 'O' : ''
    );
    const winnerName = $derived(
        quantumState.winner !== null && quantumState.winner !== 'draw'
            ? (players?.find((p) => p.slotIndex === quantumState.winner)?.name ?? 'Opponent')
            : ''
    );
    const isWinner = $derived(
        quantumState.winner !== null &&
            quantumState.winner !== 'draw' &&
            quantumState.winner === mySlotIndex
    );
    const isLoser = $derived(
        quantumState.winner !== null &&
            quantumState.winner !== 'draw' &&
            quantumState.winner !== mySlotIndex
    );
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
                            Row for {L.playerMark}: cells {L.cells.map((c) => c + 1).join(', ')} — peak move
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
    {:else if quantumState.phase === 'collapse_choice'}
        <p class="turn urgency">
            {#if isChooser}
                A loop formed. Choose how the linked marks settle (you lock one branch; the rest follows).
            {:else}
                Opponent is resolving the loop…
            {/if}
        </p>
    {:else}
        <p class="turn">
            Turn: {quantumState.currentPlayer === 0 ? 'X' : 'O'}
            {#if canPickSpooky}
                — Select <strong>two</strong> empty squares to make a linked pair.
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
</style>

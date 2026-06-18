<script lang="ts">
    import type { CSCState, Player_ } from '$lib/game/types';

    interface Props {
        state: CSCState;
        players: Player_[];
        mySlot: number | null;
        aiBusy?: boolean;
    }

    let { state, players, mySlot, aiBusy = false }: Props = $props();

    const currentPlayerName = $derived(
        players.find((p) => p.slotIndex === state.currentPlayer)?.name ?? `Player ${state.currentPlayer + 1}`
    );

    const isMyTurn = $derived(mySlot !== null && state.currentPlayer === mySlot);

    function computeStatusText(
        phase: CSCState['phase'],
        winner: CSCState['winner'],
        isMyTurnFlag: boolean,
        curName: string,
        aiBusyFlag: boolean
    ): string {
        if (phase === 'completed') {
            if (winner === 'draw') return 'Draw!';
            const winnerName = players.find((p) => p.slotIndex === winner)?.name ?? 'Unknown';
            return `${winnerName} wins!`;
        }
        if (phase === 'pawn_replace') {
            return isMyTurnFlag ? 'Choose a piece to replace your pawn' : `${curName} is choosing a piece`;
        }
        if (aiBusyFlag) return `${curName} is thinking…`;
        return isMyTurnFlag ? 'Your turn' : `${curName}'s turn`;
    }

    const statusText = $derived(computeStatusText(state.phase, state.winner, isMyTurn, currentPlayerName, aiBusy));

    const colorForPlayer = (slot: number) => players.find((p) => p.slotIndex === slot)?.color ?? '#94a3b8';
    const indicatorColor = $derived(
        state.phase === 'completed'
            ? (state.winner === 'draw' ? '#94a3b8' : colorForPlayer(state.winner as number))
            : colorForPlayer(state.currentPlayer)
    );
</script>

<div class="status-bar">
    <span class="indicator" style="background: {indicatorColor};"></span>
    <span class="status-text" class:my-turn={isMyTurn && state.phase === 'playing'}>
        {statusText}
    </span>
</div>

<style>
    .status-bar {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        padding: 0.5rem 0.85rem;
        background: rgba(30, 41, 59, 0.7);
        border-radius: 8px;
        font-size: 0.9rem;
        font-weight: 600;
        color: #e2e8f0;
        min-width: 200px;
    }

    .indicator {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        flex-shrink: 0;
    }

    .status-text.my-turn {
        color: #38bdf8;
    }
</style>

<script lang="ts">
    import type { WarfrontState } from '$lib/game/entities/gameTypes';
    import { formatMatchDuration, sortedResultsPlayers } from '$lib/game/ui/battleResults';
    import { playerOnWinningTeam, teamLabel } from '$lib/game/teams/teams';

    interface Props {
        gameState: WarfrontState;
        localSlotIndex: number | null;
    }

    let { gameState, localSlotIndex }: Props = $props();

    const sorted = $derived(sortedResultsPlayers(gameState));
    const duration = $derived(formatMatchDuration(gameState.tick));
    const showTeams = $derived(
        gameState.gameplaySettings.matchMode === 'teams' ||
            new Set(gameState.players.map(p => p.teamId)).size < gameState.players.length
    );
</script>

<p class="duration" data-testid="result-duration">Battle lasted {duration}</p>

<div class="scoreboard-scroll" data-testid="result-scoreboard">
    <table class="scoreboard">
        <thead>
            <tr>
                <th rowspan="2" class="col-commander">Commander</th>
                {#if showTeams}
                    <th rowspan="2" class="col-team">Team</th>
                {/if}
                <th rowspan="2" class="col-result">Result</th>
                <th colspan="3" class="group-head">Units</th>
                <th colspan="3" class="group-head">Structures</th>
            </tr>
            <tr>
                <th>Built</th>
                <th>Killed</th>
                <th>Lost</th>
                <th>Built</th>
                <th>Killed</th>
                <th>Lost</th>
            </tr>
        </thead>
        <tbody>
            {#each sorted as player (player.slotIndex)}
                {@const isWinner = playerOnWinningTeam(player, gameState.winnerTeamId) ||
                    (gameState.winnerTeamId === undefined && gameState.winnerId === player.slotIndex)}
                <tr
                    class:local={player.slotIndex === localSlotIndex}
                    class:winner={isWinner}
                    class:eliminated={player.eliminated && !isWinner}
                >
                    <td class="col-commander">
                        <span class="commander-cell">
                            <span class="swatch" style="background-color: {player.color}"></span>
                            <span class="name">{player.name}</span>
                        </span>
                    </td>
                    {#if showTeams}
                        <td class="col-team">{teamLabel(player.teamId)}</td>
                    {/if}
                    <td class="col-result">
                        {#if isWinner}
                            Winner
                        {:else if player.eliminated}
                            Eliminated
                        {:else}
                            —
                        {/if}
                    </td>
                    <td>{player.unitsBuilt}</td>
                    <td>{player.unitsKilled}</td>
                    <td>{player.unitsLost}</td>
                    <td>{player.structuresBuilt}</td>
                    <td>{player.structuresKilled}</td>
                    <td>{player.structuresLost}</td>
                </tr>
            {/each}
        </tbody>
    </table>
</div>

<style>
    .duration {
        margin: 0;
        color: #94a3b8;
        font-size: 0.9rem;
    }
    .scoreboard-scroll {
        width: 100%;
        overflow-x: auto;
        text-align: left;
        -webkit-overflow-scrolling: touch;
    }
    .scoreboard {
        width: 100%;
        min-width: 32rem;
        border-collapse: collapse;
        font-size: 0.8rem;
        color: #e2e8f0;
    }
    th,
    td {
        padding: 0.35rem 0.5rem;
        border-bottom: 1px solid #1e293b;
        white-space: nowrap;
    }
    th {
        color: #94a3b8;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        font-size: 0.65rem;
    }
    .group-head {
        text-align: center;
        border-bottom: 1px solid #334155;
    }
    th:not(.col-commander):not(.col-result),
    td:not(.col-commander):not(.col-result) {
        text-align: right;
        font-variant-numeric: tabular-nums;
    }
    .col-commander {
        text-align: left;
        max-width: 10rem;
    }
    .col-team {
        text-align: left;
        color: #94a3b8;
    }
    .col-result {
        text-align: left;
        color: #94a3b8;
    }
    tr.winner .col-result {
        color: #4ade80;
        font-weight: 600;
    }
    tr.local {
        background: rgba(56, 189, 248, 0.12);
    }
    tr.winner {
        background: rgba(74, 222, 128, 0.08);
    }
    tr.local.winner {
        background: rgba(56, 189, 248, 0.18);
    }
    tr.eliminated {
        opacity: 0.7;
    }
    .commander-cell {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        min-width: 0;
    }
    .swatch {
        width: 0.65rem;
        height: 0.65rem;
        border-radius: 50%;
        flex-shrink: 0;
    }
    .name {
        overflow: hidden;
        text-overflow: ellipsis;
    }
</style>

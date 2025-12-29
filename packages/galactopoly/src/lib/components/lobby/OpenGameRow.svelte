<script lang="ts">
    import { Button } from 'shared-ui';
    import type { OpenGamesManager, GameSlotInfo, OpenGame } from './OpenGamesManager';
    import { getSlotButtonVariant, formatTimeAgo } from '$lib/client/slots/slotUtils';

    export let game: OpenGame;
    export let gamesManager: OpenGamesManager;

    function handleSlotClick(slotIndex: number, slotInfo: GameSlotInfo) {
        if (slotInfo.canJoin) {
            gamesManager.joinGameInSlot(game.gameId, slotIndex);
        }
    }
</script>

<div class="game-card">
    <div class="game-header">
        <div class="game-title">
            {game.creator}'s Game
        </div>
        <div class="game-details">
            <span class="player-count">
                {game.playerCount}/{game.maxPlayers} players
            </span>
            <span class="separator">•</span>
            <span class="game-age">
                {formatTimeAgo(game.createdAt)}
            </span>
        </div>
    </div>

    <div class="player-slots">
        {#each Array(game.maxPlayers) as _, slotIndex}
            {@const slotInfo = gamesManager.getSlotInfo(game, slotIndex)}
            <div class="player-slot">
                <div class="slot-label">Player {slotIndex + 1}</div>
                <Button
                    variant={getSlotButtonVariant(slotInfo)}
                    size="sm"
                    disabled={!slotInfo.canJoin}
                    onclick={() => handleSlotClick(slotIndex, slotInfo)}
                    customClass="slot-button {slotInfo.type}"
                >
                    {slotInfo.name}
                </Button>
            </div>
        {/each}
    </div>
</div>

<style>
    .game-card {
        background: rgba(55, 65, 81, 0.5);
        border: 1px solid rgba(75, 85, 99, 0.5);
        border-radius: 0.5rem;
        padding: 1.25rem;
        margin-bottom: 1rem;
        transition: all 0.2s;
    }

    .game-card:hover {
        border-color: rgba(59, 130, 246, 0.7);
        background: rgba(55, 65, 81, 0.7);
    }

    .game-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 0.875rem;
    }

    .game-title {
        font-size: 1.1rem;
        font-weight: 600;
        color: #f8fafc;
    }

    .game-details {
        font-size: 0.9rem;
        color: #94a3b8;
    }

    .separator {
        margin: 0 0.5rem;
        opacity: 0.5;
    }

    .player-slots {
        display: grid;
        grid-template-columns: repeat(6, 1fr);
        gap: 0.5rem;
    }

    .player-slot {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.375rem;
    }

    .slot-label {
        font-size: 0.75rem;
        color: #94a3b8;
        font-weight: 500;
    }

    :global(.slot-button) {
        min-width: 0;
        width: 100%;
        font-size: 0.875rem;
        padding: 0.375rem 0.5rem;
        transition: all 0.2s;
    }

    :global(.slot-button.open:hover) {
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
    }

    :global(.slot-button.creator) {
        background: linear-gradient(135deg, #3b82f6, #1d4ed8);
    }

    :global(.slot-button.taken) {
        opacity: 0.7;
    }

    :global(.slot-button.ai) {
        opacity: 0.6;
        font-style: italic;
    }

    :global(.slot-button.disabled) {
        opacity: 0.4;
    }

    @media (max-width: 640px) {
        .player-slots {
            grid-template-columns: 1fr;
            gap: 0.75rem;
        }

        .game-header {
            flex-direction: column;
            align-items: flex-start;
            gap: 0.5rem;
        }

        :global(.slot-button) {
            min-width: 100px;
        }
    }
</style>


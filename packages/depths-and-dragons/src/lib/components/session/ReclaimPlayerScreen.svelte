<script lang="ts">
    import { Button, GameInfoHeader } from 'shared-ui';
    import type { GameRecord } from '@dnd/game-core/types';
    import { characterLabelForSlot } from '@dnd/game-core/player/playerReclaim';

    interface Props {
        game: GameRecord;
        gameId: string;
        scenarioTitle: string;
        availableSlots: number[];
        onSelect: (slotIndex: number) => void;
        onLeave: () => void;
    }

    let { game, gameId, scenarioTitle, availableSlots, onSelect, onLeave }: Props = $props();
</script>

<div class="game-page reclaim">
    <GameInfoHeader
        {gameId}
        playerCount={availableSlots.length}
        maxPlayers={game.maxPlayers}
        isConnected={false}
        headline={scenarioTitle}
    />
    <p class="intro">
        This browser does not remember which character you played. Choose an available adventurer to continue{game.status ===
        'PAUSED'
            ? ' the paused adventure'
            : ''}.
    </p>
    <div class="choices">
        {#each availableSlots as slotIndex (slotIndex)}
            {@const player = game.players.find(p => p.slotIndex === slotIndex)!}
            <button
                type="button"
                class="choice"
                style="border-left-color: {player.color}"
                onclick={() => onSelect(slotIndex)}
            >
                <span class="choice-label">Adventurer {slotIndex + 1}</span>
                <span class="choice-name">{characterLabelForSlot(game, slotIndex)}</span>
            </button>
        {/each}
    </div>
    <Button variant="secondary" onclick={onLeave}>Back to home</Button>
</div>

<style>
    .game-page.reclaim {
        min-height: 100vh;
        padding: 1.25rem;
        max-width: 40rem;
        margin: 0 auto;
        color: #f5f5f4;
        display: flex;
        flex-direction: column;
        gap: 1.25rem;
    }
    .intro {
        margin: 0;
        color: #d6d3d1;
        line-height: 1.5;
        font-size: 0.95rem;
    }
    .choices {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .choice {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 0.35rem;
        width: 100%;
        padding: 1rem 1rem 1rem 0.85rem;
        border: 1px solid #57534e;
        border-left-width: 4px;
        border-radius: 8px;
        background: rgba(30, 41, 59, 0.6);
        color: #f5f5f4;
        text-align: left;
        cursor: pointer;
        transition:
            background 0.2s,
            border-color 0.2s;
    }
    .choice:hover {
        background: rgba(180, 83, 9, 0.12);
        border-color: #b45309;
    }
    .choice-label {
        font-size: 0.75rem;
        font-weight: 600;
        color: #a8a29e;
        text-transform: uppercase;
        letter-spacing: 0.04em;
    }
    .choice-name {
        font-size: 1rem;
        font-weight: 600;
    }
</style>

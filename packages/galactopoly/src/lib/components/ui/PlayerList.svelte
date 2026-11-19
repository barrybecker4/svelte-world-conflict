<script lang="ts">
    import type { GalactopolyGameStateData, Player } from '#lib/game/entities/gameTypes.js';
    import PlayerBadge from '../board/PlayerBadge.svelte';
    import { formatCredits } from '#lib/utils/formatUtils.js';
    import type { ActionReturn } from 'svelte/action';
    import { getDisplayCredits, syncDisplayCredits, displayCreditsStore } from '#lib/client/stores/deferredPresentationStore.js';
    import { get } from 'svelte/store';
    import { TruncatedName } from 'shared-ui';

    interface Props {
        gameState: GalactopolyGameStateData;
        currentTurnSlotIndex: number;
        setCreditRef: (element: HTMLDivElement, slotIndex: number) => ActionReturn;
    }

    let { gameState, currentTurnSlotIndex, setCreditRef }: Props = $props();

    /**
     * Get players in turn order (fixed sequence, not rotated)
     * The current player will be highlighted but the order remains constant
     */
    $effect(() => {
        const credits = gameState?.playerCredits;
        const players = gameState?.players;
        if (credits && players) {
            syncDisplayCredits(credits, players);
        }
    });

    let displayCredits = $state<Record<number, number>>({});

    $effect(() => {
        const unsubscribe = displayCreditsStore.subscribe(value => {
            displayCredits = value;
        });
        return unsubscribe;
    });

    const playersInTurnOrder = $derived.by(() => {
        // Get active players (excluding eliminated)
        const eliminatedSet = new Set(gameState.eliminatedPlayers || []);
        const activePlayers = gameState.players.filter(p => !eliminatedSet.has(p.slotIndex));

        if (activePlayers.length === 0) {
            return activePlayers;
        }

        // If turn order is set, use it; otherwise use slot order
        if (gameState.turnOrder && gameState.turnOrder.length > 0) {
            // Use turn order sequence, filtering out eliminated players
            const activeSlotSet = new Set(activePlayers.map(p => p.slotIndex));
            const activeTurnOrder = gameState.turnOrder.filter(slotIndex => activeSlotSet.has(slotIndex));
            const playerMap = new Map(activePlayers.map(p => [p.slotIndex, p]));
            return activeTurnOrder.map(slotIndex => playerMap.get(slotIndex)!).filter(Boolean);
        } else {
            // No turn order set, use slot order
            return activePlayers;
        }
    });
</script>

<div class="players-list">
    {#each playersInTurnOrder as player}
        {@const isCurrentPlayer = player.slotIndex === currentTurnSlotIndex}
        {@const playerCredits = displayCredits[player.slotIndex] ?? gameState.playerCredits[player.slotIndex] ?? 0}
        {@const isEliminated = (gameState.eliminatedPlayers || []).includes(player.slotIndex)}
        <div
            class="player-row"
            class:current-player={isCurrentPlayer}
            class:eliminated={isEliminated}
            data-player-slot={player.slotIndex}
        >
            <div class="player-row-name">
                <PlayerBadge token={player.token} slotIndex={player.slotIndex} size="list" title={player.name} />
                <TruncatedName name={player.name} />
            </div>
            <div
                class="player-row-credits"
                class:negative-credits={playerCredits < 0}
                use:setCreditRef={player.slotIndex}
            >
                {formatCredits(playerCredits)}
            </div>
        </div>
    {/each}
</div>

<style>
    .players-list {
        display: flex;
        flex-direction: column;
        gap: clamp(0rem, 0.6vmin, 2rem);
    }

    .player-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
        padding: 0.2rem 0.5rem;
        border-radius: 0.375rem;
        font-size: clamp(0.95rem, 1.75vmin, 1.5rem);
        transition: all 0.2s;
        background-color: rgba(30, 41, 59, 0.3);
        min-width: 0;
    }

    .player-row.current-player {
        background-color: #1e3a5f;
        border: 1px solid #3b82f6;
        box-shadow: 0 0 8px rgba(37, 99, 235, 0.3);
    }

    .player-row-name {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        color: #e2e8f0;
        font-weight: 500;
        min-width: 0;
        flex: 1 1 0%;
    }

    .player-row.current-player .player-row-name {
        font-weight: 600;
        color: #ffffff;
    }

    .player-row-credits {
        color: #cbd5e1;
        font-weight: 600;
        font-size: clamp(0.95rem, 1.75vmin, 1.5rem);
        flex-shrink: 0;
    }

    .player-row.current-player .player-row-credits {
        color: #ffffff;
        font-weight: 600;
    }

    .player-row-credits.negative-credits {
        color: #ef4444;
        font-weight: 600;
    }

    .player-row.current-player .player-row-credits.negative-credits {
        color: #fca5a5;
        font-weight: 700;
    }

    .player-row.eliminated {
        opacity: 0.5;
    }

    .player-row.eliminated .player-row-name,
    .player-row.eliminated .player-row-credits {
        text-decoration: line-through;
    }
</style>

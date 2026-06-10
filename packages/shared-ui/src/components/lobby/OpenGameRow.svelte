<script lang="ts">
    import Button from '../ui/Button.svelte';
    import CopyToClipboardButton from '../ui/CopyToClipboardButton.svelte';
    import { getSlotButtonVariant, formatTimeAgo, type BaseSlotInfo } from '../../utils/slotUtils';
    import { buildGameInviteUrl } from '../../utils/inviteLink';

    interface OpenGame {
        gameId: string;
        creator?: string;
        playerCount: number;
        maxPlayers: number;
        createdAt: number;
    }

    interface OpenGamesManager {
        getSlotInfo(game: OpenGame, slotIndex: number): BaseSlotInfo;
        joinGameInSlot(gameId: string, slotIndex: number): void;
    }

    interface Props {
        game: OpenGame;
        gamesManager: OpenGamesManager;
        /** Fallback roster size when game.maxPlayers is missing or invalid. */
        maxPlayers?: number;
        /** Override the per-slot header label. Defaults to "Player {slotIndex + 1}". */
        slotLabel?: (slotIndex: number) => string;
    }

    let {
        game,
        gamesManager,
        maxPlayers = 4,
        slotLabel = (i: number) => `Player ${i + 1}`
    }: Props = $props();

    let rosterSize = $derived(
        typeof game.maxPlayers === 'number' && game.maxPlayers > 0 ? game.maxPlayers : maxPlayers
    );

    let visibleSlots = $derived(
        Array(rosterSize)
            .fill(0)
            .map((_, slotIndex) => ({
                slotIndex,
                slotInfo: gamesManager.getSlotInfo(game, slotIndex)
            }))
            .filter(({ slotInfo }) => slotInfo.type !== 'disabled')
    );

    function handleSlotClick(slotIndex: number, slotInfo: BaseSlotInfo) {
        if (slotInfo.canJoin) {
            gamesManager.joinGameInSlot(game.gameId, slotIndex);
        }
    }
</script>

<div class="game-card">
    <div class="game-header">
        <div class="game-title">
            <span class="game-id-label">Game: </span>
            <span class="game-id-value">{game.gameId}</span>
            <CopyToClipboardButton
                size="sm"
                variant="default"
                aria-label="Copy invite link"
                title="Copy invite link"
                copiedTitle="Copied!"
                text={buildGameInviteUrl(game.gameId)}
            />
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
        {#each visibleSlots as { slotIndex, slotInfo }}
            <div class="player-slot">
                <div class="slot-label">{slotLabel(slotIndex)}</div>
                <Button
                    variant={getSlotButtonVariant(slotInfo) as 'primary' | 'secondary' | 'danger' | 'success' | 'ghost'}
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
        background: var(--bg-panel-light, rgba(30, 41, 59, 0.8));
        border: 1px solid var(--border-light, #475569);
        border-radius: var(--radius-lg, 8px);
        padding: 1rem;
        margin-bottom: 0.75rem;
        transition: all 0.2s;
    }

    .game-card:hover {
        border-color: var(--color-primary-400, #60a5fa);
        background: var(--bg-panel-light, rgba(30, 41, 59, 0.95));
    }

    .game-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 0.75rem;
    }

    .game-title {
        font-size: 1.1rem;
        font-weight: 600;
        color: var(--text-primary, #f8fafc);
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }

    .game-id-label {
        font-weight: 500;
    }

    .game-id-value {
        font-family: monospace;
        font-weight: 600;
    }

    .game-details {
        font-size: 0.9rem;
        color: var(--text-tertiary, #94a3b8);
    }

    .separator {
        margin: 0 0.5rem;
        opacity: 0.5;
    }

    .player-slots {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        justify-content: flex-start;
    }

    .player-slot {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.375rem;
    }

    .slot-label {
        font-size: 0.75rem;
        color: var(--text-tertiary, #94a3b8);
        font-weight: 500;
    }

    :global(.slot-button) {
        min-width: 80px;
        transition: all 0.2s;
    }

    :global(.slot-button.open:hover) {
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
    }

    :global(.slot-button.creator) {
        background: linear-gradient(135deg, var(--game-accent), var(--game-accent-strong));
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
            flex-direction: column;
            gap: 0.75rem;
        }

        .game-header {
            flex-direction: column;
            align-items: flex-start;
            gap: 0.5rem;
        }

        :global(.slot-button) {
            min-width: 70px;
        }
    }
</style>

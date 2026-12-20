<script lang="ts">
    import {
        AudioButton,
        IconButton,
        WaitingRoomShell,
        createNamedSeatWaitingAdapter,
        toNamedSeatPending,
        type NamedSeatWaitingGame
    } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import ToyBadge from '#lib/components/lab/ToyBadge.svelte';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { getDifficultyPreset } from '#lib/core/coop/difficulty.js';
    import { COOP_ROLES, type CoopRole } from '#lib/core/coop/types.js';
    import { MAX_PLAYERS, PLAYER_COLORS } from '#lib/game/constants.js';
    import type { GameRecord } from '#lib/game/types.js';

    const ROLE_PREVIEW: Record<CoopRole, { title: string; focus: string }> = {
        'hardware-lead': { title: 'Hardware Lead', focus: '20% cheaper cold & hardware migrations' },
        'node-operator': { title: 'Node Operator', focus: 'Once/epoch +2,000 B relay boost' },
        'security-researcher': { title: 'Security Researcher', focus: 'Only role that can Research' },
        'wallet-owner': { title: 'Wallet Owner', focus: 'Once/epoch Shor shield' }
    };

    interface Props {
        gameId: string;
        initialGame?: GameRecord | null;
        onGameStarted?: (detail: { gameId: string }) => void;
        onGameLeft?: () => void;
        onShowInstructions?: () => void;
    }

    let { gameId, initialGame = null, onGameStarted, onGameLeft, onShowInstructions }: Props = $props();

    const storage = createClientStorage({ prefix: 'qd_' });

    function roleAt(slotIndex: number) {
        return ROLE_PREVIEW[COOP_ROLES[slotIndex % COOP_ROLES.length]!];
    }

    const adapter = createNamedSeatWaitingAdapter<GameRecord>({
        gameId,
        maxPlayers: MAX_PLAYERS,
        wsConfig: WEBSOCKET_CONFIG,
        storage,
        getPlayerColor: slotIndex => PLAYER_COLORS[slotIndex % PLAYER_COLORS.length]!,
        getGame: (id, slot) => new GameApiClient(id).getGameState(slot),
        joinGame: async (id, name, slotIndex) => {
            const result = await GameApiClient.joinGame(
                id,
                name,
                typeof slotIndex === 'number' ? { slotIndex } : undefined
            );
            return {
                success: result.success,
                player: result.player,
                gameStarted: result.game.status === 'ACTIVE'
            };
        },
        async startGame(id, slotIndex, startAnyway) {
            await new GameApiClient(id).start(slotIndex, startAnyway ? { startAnyway: true } : undefined);
        },
        async leaveGame(id, slotIndex) {
            await new GameApiClient(id).leave(slotIndex);
        },
        async moveSeat(id, fromSlotIndex, toSlotIndex) {
            await new GameApiClient(id).moveSeat(fromSlotIndex, toSlotIndex);
        },
        joinMode: 'slots',
        slotLabel: slotIndex => roleAt(slotIndex).title,
        settingsLine: game => {
            const preset = getDifficultyPreset(game?.qDayState?.difficulty);
            return { prefix: 'Mission', text: `${preset.label} · Migrate Before Q-Day` };
        },
        copy: {
            loadingText: 'Loading Q-Day…',
            joinTitle: 'Join this co-op room',
            namePlaceholder: 'Your name',
            startLabel: 'Start game',
            startAnywayLabel: 'Start with AIs for empty seats',
            startAnywayHint: 'Open seats become AI teammates when you start',
            leaveLabel: 'Leave game',
            waitingForHostText: 'Waiting for the host to start',
            autoStartHint: 'The migration starts when every seat is filled.',
            inviteShareTitle: 'Join my Q-Day co-op'
        }
    });

    const pendingInitial = $derived(initialGame ? toNamedSeatPending(initialGame) : null);
</script>

{#snippet chrome()}
    <ToyBadge />
    <IconButton
        title="How to Play"
        aria-label="How to Play"
        onclick={() => onShowInstructions?.()}
        data-testid="waiting-how-to-play"
    >
        ?
    </IconButton>
    <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
{/snippet}

{#snippet details(game: NamedSeatWaitingGame<GameRecord> | null)}
    {#if game?.qDayState}
        {@const preset = getDifficultyPreset(game.qDayState.difficulty)}
        <section class="mission-card" data-testid="waiting-mission-preview">
            <div class="mission-top">
                <h2>Migrate Before Q-Day</h2>
                <span class="diff-pill">{preset.label}</span>
            </div>
            <p class="mission-blurb">
                Save at least half the starting value across five Schnorr wallets before Q-Day. These TOY upgrades are
                not active Bitcoin signature rules. AI teammates can fill empty seats.
            </p>
            <div class="mission-stats">
                <span>
                    <strong
                        >{preset.migrationsPerEpoch === null
                            ? 'Uncapped'
                            : `${preset.migrationsPerEpoch}/epoch`}</strong
                    >
                    migrations
                </span>
                <span>
                    <strong>{preset.blockBytesPerEpoch.toLocaleString()} B</strong> / epoch
                </span>
                <span>
                    Q-Day at <strong>Q={game.qDayState.qDayThreshold ?? preset.qDayThreshold}</strong>
                </span>
                <span>
                    <strong>{game.qDayState.maxEpochs ?? preset.maxEpochs}</strong> max epochs
                </span>
            </div>
        </section>
        <p class="role-flavor" data-testid="role-flavor-note">
            Every player can choose schemes and migrate wallets. Your seat gives you a special ability. Switch seat to
            change roles before the game starts.
        </p>
    {/if}
{/snippet}

{#snippet slotFooter(slotIndex: number)}
    <span class="slot-role">{roleAt(slotIndex).focus}</span>
{/snippet}

<WaitingRoomShell
    {gameId}
    {adapter}
    initialGame={pendingInitial}
    {onGameStarted}
    {onGameLeft}
    {chrome}
    {details}
    {slotFooter}
/>

<style>
    .mission-card {
        border: 1px solid color-mix(in srgb, var(--game-accent-500, #14b8a6) 40%, transparent);
        border-radius: 0.75rem;
        padding: 0.85rem 1rem;
        margin: 0.75rem 0;
        background: color-mix(in srgb, #134e4a 35%, transparent);
    }
    .mission-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
    }
    .mission-top h2 {
        margin: 0;
        font-size: 1.05rem;
    }
    .diff-pill {
        font-size: 0.75rem;
        padding: 0.15rem 0.5rem;
        border-radius: 999px;
        background: rgba(20, 184, 166, 0.2);
    }
    .mission-blurb,
    .role-flavor {
        margin: 0.5rem 0 0;
        color: #cbd5e1;
        font-size: 0.85rem;
        line-height: 1.4;
    }
    .mission-stats {
        display: flex;
        flex-wrap: wrap;
        gap: 0.65rem 1rem;
        margin-top: 0.65rem;
        font-size: 0.8rem;
        color: #94a3b8;
    }
    .slot-role {
        font-size: 0.75rem;
        color: #94a3b8;
        padding-left: 0.25rem;
    }
</style>

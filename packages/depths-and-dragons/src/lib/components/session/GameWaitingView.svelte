<script lang="ts">
    import { WaitingRoomShell, createNamedSeatWaitingAdapter, toNamedSeatPending } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { MAX_PLAYERS, PLAYER_COLORS } from '@dnd/game-core/player/limits';
    import type { GameRecord, PlayerSetup } from '@dnd/game-core/types';
    import JoinGameDialog from '#lib/components/lobby/JoinGameDialog.svelte';

    interface Props {
        game: GameRecord;
        gameId: string;
        scenarioTitle: string;
        joinedCount?: number;
        wsConnected?: boolean;
        getSlotInfo?: (slotIndex: number) => unknown;
        onGameStarted?: () => void;
        onGameLeft?: () => void;
    }

    let { game, gameId, scenarioTitle, onGameStarted, onGameLeft }: Props = $props();

    const storage = createClientStorage({ prefix: 'dnd_' });

    type DndWaitingRecord = GameRecord & {
        players: Array<{ slotIndex: number; name?: string | null; isAI?: boolean }>;
        roomCode?: string;
    };

    let setupPlayerName = $state('');
    let resolveSetup = $state<((setup: PlayerSetup | null) => void) | null>(null);

    function requestSetup(name: string): Promise<PlayerSetup> {
        setupPlayerName = name;
        return new Promise((resolve, reject) => {
            resolveSetup = setup => {
                resolveSetup = null;
                if (!setup) reject(new Error('Character setup is required to join.'));
                else resolve(setup);
            };
        });
    }

    const adapter = createNamedSeatWaitingAdapter<DndWaitingRecord>({
        gameId,
        maxPlayers: MAX_PLAYERS,
        wsConfig: WEBSOCKET_CONFIG,
        storage,
        getPlayerColor: slotIndex => PLAYER_COLORS[slotIndex % PLAYER_COLORS.length]!,
        getGame: id => GameApiClient.getGameState(id) as Promise<DndWaitingRecord>,
        joinGame: async (id, name, slotIndex) => {
            const setup = await requestSetup(name);
            const result = await GameApiClient.joinGame(id, setup, slotIndex, crypto.randomUUID());
            storage.saveGameCreator(id, {
                playerId: String(result.playerSlotIndex),
                playerSlotIndex: result.playerSlotIndex,
                playerName: setup.characterName || name,
                claimId: result.claimId
            });
            return {
                player: { slotIndex: result.playerSlotIndex, name: setup.characterName || name },
                gameStarted: result.game.status === 'ACTIVE'
            };
        },
        async startGame(id, slotIndex) {
            const claimId = storage.loadGameCreator(id)?.claimId?.trim();
            if (!claimId) throw new Error('Missing seat claim');
            await GameApiClient.startGame(id, slotIndex, claimId);
        },
        async leaveGame(id, slotIndex) {
            const claimId = storage.loadGameCreator(id)?.claimId?.trim();
            if (!claimId) throw new Error('Missing seat claim');
            await GameApiClient.leaveGame(id, slotIndex, claimId);
        },
        joinMode: 'slots',
        hostCanStartWithOpenSlots: false,
        settingsLine: () => ({ prefix: 'Adventure', text: scenarioTitle }),
        copy: {
            loadingText: 'Loading adventure…',
            joinTitle: 'Join this table',
            namePlaceholder: 'Character name',
            startLabel: 'Start adventure',
            startAnywayLabel: 'Start now with current players',
            startAnywayHint: '',
            leaveLabel: 'Leave game',
            waitingForHostText: 'Waiting for the host to start',
            autoStartHint: 'The adventure begins when every seat at the table is filled.',
            inviteShareTitle: 'Join my Depths & Dragons table'
        }
    });

    const pendingInitial = $derived(toNamedSeatPending(game as DndWaitingRecord));
</script>

<JoinGameDialog
    isOpen={!!resolveSetup}
    playerName={setupPlayerName}
    onsubmit={setup => resolveSetup?.(setup)}
    onclose={() => resolveSetup?.(null)}
/>

<WaitingRoomShell
    {gameId}
    {adapter}
    initialGame={pendingInitial}
    onGameStarted={() => onGameStarted?.()}
    {onGameLeft}
/>

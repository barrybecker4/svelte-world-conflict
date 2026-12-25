<script lang="ts">
    import { WaitingRoomShell, createPendingSlotInfoBuilder, type WaitingRoomAdapter } from 'shared-ui';
    import type { PendingGameConfiguration, PlayerRecord, PlayerSetup } from '#lib/game/types.js';
    import { joinGame } from '#lib/client/lobby/lobbyApi.js';
    import JoinGameDialog from '#lib/components/lobby/JoinGameDialog.svelte';
    import {
        fetchWaitingRoomGame,
        leaveWaitingRoomGame,
        startWaitingRoomGame
    } from '#lib/composables/waiting-room/waitingRoomApi.js';
    import {
        buildWaitingRoomJoinResult,
        preserveWaitingRoomPlayerId
    } from '#lib/composables/waiting-room/waitingRoomSeat.js';
    import {
        loadGameCreator,
        removeGameCreator,
        loadPlayerName,
        saveGameCreator,
        savePlayerName
    } from '#lib/client/stores/clientStorage.js';
    import { MAX_PLAYERS_LIMIT } from '#lib/game/constants/config/defaultGameConfig.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';

    type WaitingGame = {
        status: string;
        roomCode?: string;
        hostSlotIndex?: number;
        players: PlayerRecord[];
        pendingConfiguration?: PendingGameConfiguration;
        rematchArrivedSlots?: number[];
    };

    type NormalizedWaitingGame = WaitingGame & {
        players: Array<PlayerRecord & { slotIndex: number }>;
    };

    interface Props {
        gameId: string;
        initialGame?: WaitingGame | null;
        spectate?: boolean;
        ongameJoined?: () => void;
        onGameStarted?: (detail: { gameId: string }) => void;
        onGameLeft?: () => void;
    }

    let { gameId, initialGame = null, onGameStarted, onGameLeft }: Props = $props();

    function normalizeWaitingGame(game: WaitingGame | null): NormalizedWaitingGame | null {
        if (!game) return null;
        return {
            ...game,
            players: game.players.map((player, index) => ({
                ...player,
                slotIndex: player.slotIndex ?? index
            }))
        };
    }

    const normalizedInitial = $derived(normalizeWaitingGame(initialGame));

    const PLAYER_PALETTE = [
        '#ef4444',
        '#f97316',
        '#eab308',
        '#22c55e',
        '#06b6d4',
        '#3b82f6',
        '#8b5cf6',
        '#d946ef',
        '#f43f5e',
        '#84cc16'
    ];

    let setupPlayerName = $state('');
    let resolveSetup = $state<((setup: PlayerSetup | null) => void) | null>(null);

    function requestSetup(name: string): Promise<PlayerSetup> {
        setupPlayerName = name;
        return new Promise((resolve, reject) => {
            resolveSetup = setup => {
                resolveSetup = null;
                if (!setup) reject(new Error('Company setup is required to join.'));
                else resolve(setup);
            };
        });
    }

    const adapter: WaitingRoomAdapter<NormalizedWaitingGame> = {
        maxPlayers: MAX_PLAYERS_LIMIT,
        wsConfig: WEBSOCKET_CONFIG,
        joinMode: 'slots',
        storage: {
            loadGameCreator(id) {
                const info = loadGameCreator(id);
                if (!info) return null;
                return {
                    playerId: info.playerId,
                    playerSlotIndex: info.playerSlotIndex,
                    playerName: info.playerName,
                    isCreator: info.isCreator === true
                };
            },
            saveGameCreator(id, record) {
                const next = preserveWaitingRoomPlayerId(loadGameCreator(id), record);
                saveGameCreator(id, {
                    playerId: next.playerId,
                    playerSlotIndex: next.playerSlotIndex,
                    playerName: next.playerName,
                    isCreator: next.isCreator
                });
            },
            clearGameCreator() {
                removeGameCreator(gameId);
            },
            loadPlayerName,
            savePlayerName
        },
        game: {
            async getGame(id) {
                const game = await fetchWaitingRoomGame(id);
                return normalizeWaitingGame(game as WaitingGame)!;
            },
            async joinGame(id, name, slotIndex) {
                const setup = await requestSetup(name);
                localStorage.setItem('its_player_setup', JSON.stringify(setup));
                const result = await joinGame(id, name, setup, slotIndex);
                saveGameCreator(id, {
                    playerId: result.playerId,
                    playerSlotIndex: result.playerSlotIndex,
                    playerName: name,
                    isCreator: false
                });
                return buildWaitingRoomJoinResult(result.playerSlotIndex, name);
            },
            async startGame(id) {
                await startWaitingRoomGame(id);
            },
            async leaveGame(id, slotIndex) {
                const creator = loadGameCreator(id);
                const failed = await leaveWaitingRoomGame(id, creator?.playerId ?? String(slotIndex));
                if (failed?.error) throw new Error(failed.error);
            }
        },
        buildSlotInfo: createPendingSlotInfoBuilder({
            maxPlayers: MAX_PLAYERS_LIMIT,
            getPlayerColor: slotIndex => PLAYER_PALETTE[slotIndex % PLAYER_PALETTE.length]!
        }),
        settingsLine: game => ({
            prefix: 'Companies',
            text: `${game?.pendingConfiguration?.playerSlots.length ?? '?'} seats`
        }),
        copy: {
            loadingText: 'Loading game...',
            joinTitle: 'Join this game',
            namePlaceholder: 'Player name...',
            startLabel: 'Start game',
            startAnywayLabel: 'Start with AIs for empty seats',
            startAnywayHint: 'Open seats become AI when you start',
            leaveLabel: 'Leave game',
            waitingForHostText: 'Waiting for the host to start',
            inviteShareTitle: 'Join my Into the Singularity game'
        }
    };
</script>

<JoinGameDialog
    isOpen={!!resolveSetup}
    playerName={setupPlayerName}
    onsubmit={setup => resolveSetup?.(setup)}
    onclose={() => resolveSetup?.(null)}
/>

<WaitingRoomShell {gameId} {adapter} initialGame={normalizedInitial} {onGameStarted} {onGameLeft} />

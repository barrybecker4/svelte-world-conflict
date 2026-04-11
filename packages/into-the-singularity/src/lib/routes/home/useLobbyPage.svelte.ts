import { onMount } from 'svelte';
import {
    fetchGamesForLobby,
    getGameRemovedIdFromMessage,
    getGameUpdatedFromMessage,
    getOptimisticGameFromMessage,
    mergeFetchedLobbyGamesWithExisting,
    mergeGameUpdateIntoGames,
    mergeOptimisticIntoGames,
    submitJoinGame,
    submitCreateGame,
    type GameCreatedPayload,
    type LobbyGame
} from '$lib/routes/home/lobbyState';
import { loadPlayerName, savePlayerName } from '$lib/client/stores/clientStorage';
import type { PlayerSetup } from '$lib/game/types';
import type { LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { logger } from 'multiplayer-framework/shared';

export type View = 'home' | 'lobby' | 'configure';

export interface UseLobbyPageOptions {
    setView: (next: View) => void;
    getPlayerName: () => string;
    setPlayerName: (name: string) => void;
    setShowNameInput: (show: boolean) => void;
    getGames: () => LobbyGame[];
    setGames: (games: LobbyGame[]) => void;
    setLoading: (loading: boolean) => void;
    setError: (error: string | null) => void;
    setShowInstructionsModal: (show: boolean) => void;
    setUserName: (name: string) => void;
    setShowJoinDialog: (show: boolean) => void;
    onConfigurationClose: () => void;
}

export function useLobbyPage(options: UseLobbyPageOptions) {
    const {
        setView,
        getPlayerName,
        setPlayerName,
        setShowNameInput,
        getGames,
        setGames,
        setLoading,
        setError,
        setShowInstructionsModal,
        setUserName,
        setShowJoinDialog,
        onConfigurationClose
    } = options;
    let pendingJoinGameId = $state<string | null>(null);
    let pendingJoinSlotIndex = $state<number | null>(null);
    let isInitialLoad = $state(true);

    onMount(() => {
        applyStoredName();
    });

    function applyStoredName() {
        const storedName = loadPlayerName();
        setUserName(storedName ?? '');
        if (!storedName) return;
        setPlayerName(storedName);
        setShowNameInput(false);
        loadGames();
    }

    function handleLobbyUpdate(message?: LobbyUpdateMessage) {
        const optimisticGame = getOptimisticGameFromMessage(message);
        if (optimisticGame) {
            setLoading(false);
            setGames(mergeOptimisticIntoGames(getGames(), optimisticGame));
            return;
        }
        const removedId = getGameRemovedIdFromMessage(message);
        if (removedId) {
            setLoading(false);
            setGames(getGames().filter(g => g.gameId !== removedId));
            return;
        }
        const updatedGame = getGameUpdatedFromMessage(message);
        if (updatedGame) {
            setLoading(false);
            setGames(mergeGameUpdateIntoGames(getGames(), updatedGame));
            return;
        }
        loadGames();
    }

    async function loadGames(optimisticGame?: LobbyGame) {
        if (isInitialLoad) setLoading(true);
        setError(null);
        try {
            const result = await fetchGamesForLobby(optimisticGame);
            setGames(mergeFetchedLobbyGamesWithExisting(getGames(), result.games));
            if (result.error) setError(result.error);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load games');
            logger.error('Failed to load games:', err);
        } finally {
            setLoading(false);
            isInitialLoad = false;
        }
    }

    function clearPendingJoin() {
        setShowJoinDialog(false);
        pendingJoinGameId = null;
        pendingJoinSlotIndex = null;
    }

    function handleJoinGame(gameId: string, slotIndex: number) {
        pendingJoinGameId = gameId;
        pendingJoinSlotIndex = slotIndex;
        setShowJoinDialog(true);
    }

    async function handleJoinDialogSubmit(playerSetup: PlayerSetup) {
        if (!pendingJoinGameId || pendingJoinSlotIndex === null) return;
        const gameId = pendingJoinGameId;
        const slotIndex = pendingJoinSlotIndex;
        setShowJoinDialog(false);
        const result = await submitJoinGame(gameId, slotIndex, getPlayerName(), playerSetup);
        if (result.error) {
            setError(result.error);
            pendingJoinGameId = null;
            pendingJoinSlotIndex = null;
        }
    }

    function handleJoinDialogClose() {
        clearPendingJoin();
    }

    function handleNameSubmit(name: string) {
        setPlayerName(name);
        savePlayerName(name);
        setShowNameInput(false);
        loadGames();
    }

    function handleNameChange(name: string) {
        setPlayerName(name);
        savePlayerName(name);
    }

    function handleGameJoin(
        event: { gameId: string; slotIndex: number } | CustomEvent<{ gameId: string; slotIndex: number }>
    ) {
        const gameId = 'detail' in event ? event.detail.gameId : event.gameId;
        const slotIndex = 'detail' in event ? event.detail.slotIndex : event.slotIndex;
        handleJoinGame(gameId, slotIndex);
    }

    function openHowToPlay() {
        setUserName(loadPlayerName() || '');
        setShowInstructionsModal(true);
    }

    function handleInstructionsComplete() {
        setShowInstructionsModal(false);
    }

    function handleConfigurationClose() {
        onConfigurationClose();
    }

    async function handleGameCreated(payload: GameCreatedPayload) {
        const result = await submitCreateGame(payload);
        if (result.error) {
            setError(`Failed to create game: ${result.error}`);
        }
    }

    return {
        handleLobbyUpdate,
        loadGames,
        handleJoinGame,
        handleJoinDialogSubmit,
        handleJoinDialogClose,
        handleNameSubmit,
        handleNameChange,
        handleGameJoin,
        setView,
        openHowToPlay,
        handleInstructionsComplete,
        handleConfigurationClose,
        handleGameCreated
    };
}

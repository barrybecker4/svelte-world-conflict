import { onMount } from 'svelte';
import { applyLobbyUpdate } from 'shared-ui';
import {
    createItsLobbyMergeOptions,
    fetchGamesForLobby,
    mergeFetchedLobbyGamesWithExisting,
    submitJoinGame,
    submitCreateGame,
    type GameCreatedPayload,
    type LobbyGame
} from '#lib/routes/home/lobbyState.js';
import { loadPlayerName, savePlayerName } from '#lib/client/stores/clientStorage.js';
import type { PlayerSetup } from '#lib/game/types.js';
import type { LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { logger } from 'multiplayer-framework/shared';
import { resolveLobbyPlayerName, shouldOpenLobbyView } from 'shared-ui';

export type View = 'home' | 'lobby' | 'configure';

export interface UseLobbyPageOptions {
    platformDisplayName?: string | null;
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
        platformDisplayName = null,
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
    let isInitialLoad = $state(true);

    onMount(() => {
        applyStoredName();
        if (shouldOpenLobbyView()) setView('lobby');
    });

    function applyStoredName() {
        const resolved = resolveLobbyPlayerName(loadPlayerName(), platformDisplayName);
        setUserName(resolved.playerName ?? '');
        if (resolved.playerName) {
            setPlayerName(resolved.playerName);
            setShowNameInput(false);
            if (resolved.prefilledFromPlatform || resolved.nameConfirmed) {
                savePlayerName(resolved.playerName);
            }
        }
        loadGames();
    }

    function handleLobbyUpdate(message?: LobbyUpdateMessage) {
        applyLobbyUpdate(
            {
                getGames,
                setGames,
                setLoading,
                onFallbackLoad: () => loadGames()
            },
            message,
            createItsLobbyMergeOptions()
        );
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
    }

    function handleJoinGame(gameId: string) {
        pendingJoinGameId = gameId;
        if (!getPlayerName().trim()) {
            setShowNameInput(true);
            return;
        }
        setShowJoinDialog(true);
    }

    async function handleJoinDialogSubmit(playerSetup: PlayerSetup) {
        if (!pendingJoinGameId) return;
        const gameId = pendingJoinGameId;
        setShowJoinDialog(false);
        const result = await submitJoinGame(gameId, getPlayerName(), playerSetup);
        if (result.error) {
            setError(result.error);
            pendingJoinGameId = null;
        }
    }

    function handleJoinDialogClose() {
        clearPendingJoin();
    }

    function handleNameSubmit(name: string) {
        setPlayerName(name);
        savePlayerName(name);
        setShowNameInput(false);
        if (pendingJoinGameId) {
            setShowJoinDialog(true);
            return;
        }
        loadGames();
    }

    function handleNameChange(name: string) {
        setPlayerName(name);
        savePlayerName(name);
    }

    function handleGameJoin(event: { gameId: string } | CustomEvent<{ gameId: string }>) {
        const gameId = 'detail' in event ? event.detail.gameId : event.gameId;
        handleJoinGame(gameId);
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

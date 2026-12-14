import { onDestroy, onMount } from 'svelte';
import { goto } from '$app/navigation';
import { OpenGamesManager, type OpenGame } from '#lib/components/lobby/OpenGamesManager.js';
import { GameApiClient } from '#lib/client/api/GameApiClient.js';
import { describeJoinFailure, normalizeJoinGameId } from '#lib/client/lobby/joinById.js';
import { loadPlayerName, savePlayerName } from '#lib/client/stores/clientStorage.js';
import { createAndEnterGame, type CreateGameDetail } from '#lib/routes/home/createGameFlow.js';
import { bindOpenGamesManager, type OpenGamesBindings } from '#lib/routes/home/bindOpenGamesManager.js';
import type { HomeView } from '#lib/routes/home/homeView.js';
import { shouldEnableLobbyWs } from '#lib/routes/home/lobbyEnablement.js';
import { joinByRoomCode, playWithFriends } from '#lib/client/partyStart.js';
import type { LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { resolveLobbyPlayerName } from 'shared-ui';

export type { HomeView };

export function useHomeLobbyPage(platformDisplayName: string | null = null) {
    let currentView = $state<HomeView>('home');
    let showInstructionsModal = $state(false);
    let playerName = $state('');
    let showNameInput = $state(true);
    let gamesManager = $state<OpenGamesManager | undefined>(undefined);
    let games: OpenGame[] = $state([]);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);

    let bindings: OpenGamesBindings | undefined;

    function destroyGamesManager() {
        bindings?.destroy();
        bindings = undefined;
        gamesManager = undefined;
    }

    function initializeGamesManager() {
        destroyGamesManager();
        bindings = bindOpenGamesManager({
            onGames: value => {
                games = value;
            },
            onLoading: value => {
                loading = value;
            },
            onError: value => {
                error = value;
            },
            onWsConnected: value => {
                wsConnected = value;
            }
        });
        gamesManager = bindings.manager;
    }

    function persistPlayerName(name: string) {
        playerName = name;
        savePlayerName(name);
    }

    onMount(() => {
        const resolved = resolveLobbyPlayerName(loadPlayerName(), platformDisplayName);
        if (resolved.playerName) {
            playerName = resolved.playerName;
            showNameInput = false;
            if (resolved.prefilledFromPlatform || resolved.nameConfirmed) {
                savePlayerName(resolved.playerName);
            }
            initializeGamesManager();
        }
    });

    onDestroy(() => {
        destroyGamesManager();
    });

    $effect(() => {
        if (currentView === 'lobby' && !showNameInput && gamesManager) {
            gamesManager.loadOpenGames();
        }
    });

    function handleNameSubmitFromInput({ name }: { name: string }) {
        const firstEntry = !gamesManager;
        persistPlayerName(name);
        showNameInput = false;
        if (firstEntry) initializeGamesManager();
    }

    /** Reopen the callsign screen to change a saved name. */
    function editName() {
        showNameInput = true;
    }

    /** Leave the callsign screen without changing an existing name. */
    function cancelEditName() {
        if (playerName) showNameInput = false;
    }

    function handleNameSubmit(name: string) {
        persistPlayerName(name);
    }

    function handleNameChange(name: string) {
        persistPlayerName(name);
    }

    function handleRetry() {
        gamesManager?.loadOpenGames();
    }

    function goHome() {
        currentView = 'home';
    }

    function goLobby() {
        currentView = 'lobby';
    }

    function goConfigure() {
        currentView = 'configure';
    }

    function openInstructions() {
        showInstructionsModal = true;
    }

    function closeInstructions() {
        showInstructionsModal = false;
    }

    async function handleJoinByGameId(rawId: string) {
        const gameId = normalizeJoinGameId(rawId);
        try {
            await GameApiClient.getGame(gameId);
        } catch (err) {
            throw new Error(describeJoinFailure(gameId, err));
        }
        await goto(`/game/${gameId}`);
    }

    async function handleGameCreated(detail: CreateGameDetail) {
        const outcome = await createAndEnterGame(playerName, detail);
        if (!outcome.ok) {
            throw new Error(outcome.error);
        }
    }

    function handleLobbyUpdate(message?: LobbyUpdateMessage) {
        gamesManager?.handleLobbyUpdate(message);
    }

    function setWsConnected(connected: boolean) {
        gamesManager?.wsConnected.set(connected);
    }

    function lobbyWsEnabled(): boolean {
        return shouldEnableLobbyWs(currentView, showNameInput, !!gamesManager);
    }

    return {
        get currentView() {
            return currentView;
        },
        get showInstructionsModal() {
            return showInstructionsModal;
        },
        get playerName() {
            return playerName;
        },
        get showNameInput() {
            return showNameInput;
        },
        get gamesManager() {
            return gamesManager;
        },
        get games() {
            return games;
        },
        get loading() {
            return loading;
        },
        get error() {
            return error;
        },
        get wsConnected() {
            return wsConnected;
        },
        handleNameSubmitFromInput,
        editName,
        cancelEditName,
        handleNameSubmit,
        handleNameChange,
        handleRetry,
        goHome,
        goLobby,
        goConfigure,
        openInstructions,
        closeInstructions,
        handleJoinByGameId,
        handleGameCreated,
        handleLobbyUpdate,
        setWsConnected,
        shouldEnableLobbyWs: lobbyWsEnabled,
        playWithFriends: () => playWithFriends(playerName),
        joinByRoomCode
    };
}

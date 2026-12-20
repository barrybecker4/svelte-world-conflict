import { onDestroy, onMount } from 'svelte';
import { OpenGamesManager, type OpenGame } from '#lib/client/lobby/OpenGamesManager.js';
import { loadPlayerName, savePlayerName } from '#lib/client/stores/clientStorage.js';
import { createAndEnterGame, type CreateGameDetail } from '#lib/routes/home/createGameFlow.js';
import { bindOpenGamesManager, type OpenGamesBindings } from '#lib/routes/home/bindOpenGamesManager.js';
import type { HomeView } from '#lib/routes/home/homeView.js';
import { shouldEnableLobbyWs } from '#lib/routes/home/lobbyEnablement.js';
import type { LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { resolveLobbyPlayerName, shouldOpenLobbyView } from 'shared-ui';

export type { HomeView };

export function useHomeLobbyPage(platformDisplayName: string | null = null) {
    let currentView = $state<HomeView>('home');
    let showInstructionsModal = $state(false);
    let playerName = $state('');
    let showNameInput = $state(false);
    let gamesManager = $state<OpenGamesManager | undefined>(undefined);
    let games: OpenGame[] = $state([]);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let pendingCreate: CreateGameDetail | null = null;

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
        }
        initializeGamesManager();
        if (shouldOpenLobbyView()) currentView = 'lobby';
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
        persistPlayerName(name);
        showNameInput = false;
        initializeGamesManager();
        const detail = pendingCreate;
        pendingCreate = null;
        if (detail) void handleGameCreated(detail);
    }

    /** Reopen the callsign screen to change a saved name. */
    function editName() {
        showNameInput = true;
    }

    /** Leave the callsign screen without changing an existing name. */
    function cancelEditName() {
        pendingCreate = null;
        showNameInput = false;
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

    async function handleGameCreated(detail: CreateGameDetail) {
        if (!playerName.trim()) {
            pendingCreate = detail;
            showNameInput = true;
            return;
        }
        const outcome = await createAndEnterGame(playerName, detail);
        if (!outcome.ok) {
            error = outcome.error;
            currentView = 'lobby';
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
        handleGameCreated,
        handleLobbyUpdate,
        setWsConnected,
        shouldEnableLobbyWs: lobbyWsEnabled
    };
}

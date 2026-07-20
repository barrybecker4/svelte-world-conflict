import { onDestroy, onMount } from 'svelte';
import { OpenGamesManager, type OpenGame } from '$lib/client/lobby/OpenGamesManager';
import { loadPlayerName, savePlayerName } from '$lib/client/stores/clientStorage';
import { createAndEnterGame, type CreateGameDetail } from '$lib/routes/home/createGameFlow';
import type { LobbyUpdateMessage } from 'multiplayer-framework/shared';

export type HomeView = 'home' | 'lobby' | 'configure';

export function useHomeLobbyPage() {
    let currentView = $state<HomeView>('home');
    let showInstructionsModal = $state(false);
    let playerName = $state('');
    let showNameInput = $state(true);
    let gamesManager = $state<OpenGamesManager | undefined>(undefined);
    let games: OpenGame[] = $state([]);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);

    let unsubscribers: Array<() => void> = [];

    function clearSubscriptions() {
        for (const unsub of unsubscribers) {
            unsub();
        }
        unsubscribers = [];
    }

    function destroyGamesManager() {
        clearSubscriptions();
        gamesManager?.destroy();
        gamesManager = undefined;
    }

    function initializeGamesManager() {
        destroyGamesManager();
        const manager = new OpenGamesManager();
        gamesManager = manager;
        void manager.loadOpenGames();

        unsubscribers = [
            manager.games.subscribe(value => {
                games = value;
            }),
            manager.loading.subscribe(value => {
                loading = value;
            }),
            manager.error.subscribe(value => {
                error = value;
            }),
            manager.wsConnected.subscribe(value => {
                wsConnected = value;
            })
        ];
    }

    onMount(() => {
        const storedName = loadPlayerName();
        if (storedName) {
            playerName = storedName;
            showNameInput = false;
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
        playerName = name;
        savePlayerName(name);
        showNameInput = false;
        initializeGamesManager();
    }

    function handleNameSubmit(name: string) {
        playerName = name;
        savePlayerName(name);
    }

    function handleNameChange(name: string) {
        playerName = name;
        savePlayerName(name);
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

    function shouldPollLobby(): boolean {
        return (
            (currentView === 'home' || currentView === 'lobby') &&
            !showNameInput &&
            !!gamesManager &&
            !wsConnected
        );
    }

    function shouldEnableLobbyWs(): boolean {
        return (currentView === 'home' || currentView === 'lobby') && !showNameInput && !!gamesManager;
    }

    function pollOpenGames() {
        if (shouldPollLobby() && gamesManager) {
            void gamesManager.loadOpenGames();
        }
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
        shouldEnableLobbyWs,
        pollOpenGames
    };
}

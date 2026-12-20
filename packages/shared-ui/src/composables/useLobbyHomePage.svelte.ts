import { onMount } from 'svelte';
import type { Writable } from 'svelte/store';
import type { WebSocketConfig, LobbyUpdateMessage } from 'multiplayer-framework/shared';
import type { ClientStorage } from 'multiplayer-framework/shared';
import { useLobbyWebSocket } from './useLobbyWebSocket';
import type { LobbyGameRow, LobbyGamesManagerLike } from '../lobby/types';
import { resolveLobbyPlayerName } from '../utils/lobbyPlayerName';
import { shouldOpenLobbyView } from '../utils/lobbyHome';

export type LobbyHomeView = 'name' | 'home' | 'lobby';

export type LobbyGamesManager<TGame extends LobbyGameRow = LobbyGameRow> = LobbyGamesManagerLike & {
    destroy(): void;
    loadOpenGames(): Promise<void>;
    handleLobbyUpdate(message?: LobbyUpdateMessage): void;
    games: Writable<TGame[]>;
    loading: Writable<boolean>;
    error: Writable<string | null>;
    wsConnected: Writable<boolean>;
};

export interface UseLobbyHomePageOptions<TGame extends LobbyGameRow> {
    storage: ClientStorage;
    gameIdentifier: string;
    websocketConfig: WebSocketConfig;
    createGamesManager: () => LobbyGamesManager<TGame>;
    initialView?: LobbyHomeView;
    /** Platform account display name for prefill when local name is empty/generic. */
    platformDisplayName?: string | null;
}

export function useLobbyHomePage<TGame extends LobbyGameRow>(options: UseLobbyHomePageOptions<TGame>) {
    const {
        storage,
        gameIdentifier,
        websocketConfig,
        createGamesManager,
        initialView = 'home',
        platformDisplayName = null
    } = options;

    let view = $state<LobbyHomeView>(initialView === 'name' ? 'home' : initialView);
    let showNameInput = $state(false);
    let pendingAfterName: (() => void) | null = null;
    let playerName = $state('');
    let gamesManager = $state<LobbyGamesManager<TGame> | null>(null);
    let games = $state<TGame[]>([]);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let connectionError = $state<string | null>(null);
    let wsConnected = $state(false);

    let unsub: (() => void)[] = [];

    const lobbySocket = useLobbyWebSocket({
        config: websocketConfig,
        gameIdentifier,
        onUpdate: message => gamesManager?.handleLobbyUpdate(message),
        enabled: () => (view === 'home' || view === 'lobby') && !!gamesManager,
        onConnectionChange: connected => {
            if (connected) connectionError = null;
            gamesManager?.wsConnected.set(connected);
        },
        onError: err => {
            connectionError = err.message;
        }
    });

    function retry() {
        if (!wsConnected) void lobbySocket.reconnect();
        else connectionError = null;
        void gamesManager?.loadOpenGames();
    }

    function initGamesManager() {
        if (gamesManager) return;
        gamesManager = createGamesManager();
        unsub = [
            gamesManager.games.subscribe(v => (games = v as TGame[])),
            gamesManager.loading.subscribe(v => (loading = v)),
            gamesManager.error.subscribe(v => (error = v)),
            gamesManager.wsConnected.subscribe(v => (wsConnected = v))
        ];
        void gamesManager.loadOpenGames();
    }

    // Prefer onMount cleanup over onDestroy so SSR does not touch ssr_context when
    // shared-ui and the game resolve different `svelte` package copies.
    onMount(() => {
        const resolved = resolveLobbyPlayerName(storage.loadPlayerName(), platformDisplayName);
        if (resolved.playerName) {
            playerName = resolved.playerName;
            if (resolved.prefilledFromPlatform || resolved.nameConfirmed) {
                storage.savePlayerName(resolved.playerName);
            }
        }
        initGamesManager();
        if (shouldOpenLobbyView()) view = 'lobby';

        return () => {
            unsub.forEach(fn => fn());
            gamesManager?.destroy();
        };
    });

    function handleNameSubmit(name: string) {
        playerName = name.trim();
        storage.savePlayerName(name);
        showNameInput = false;
        initGamesManager();
        const next = pendingAfterName;
        pendingAfterName = null;
        next?.();
    }

    function requestName(action: () => void) {
        if (playerName.trim()) {
            action();
            return;
        }
        pendingAfterName = action;
        showNameInput = true;
    }

    function cancelNameRequest() {
        pendingAfterName = null;
        showNameInput = false;
    }

    function handleNameChange(name: string) {
        playerName = name;
        storage.savePlayerName(name);
    }

    function goToLobby() {
        view = 'lobby';
        initGamesManager();
    }

    function goHome() {
        view = 'home';
    }

    return {
        get view() {
            return view;
        },
        set view(next: LobbyHomeView) {
            view = next;
        },
        get showNameInput() {
            return showNameInput;
        },
        get playerName() {
            return playerName;
        },
        set playerName(name: string) {
            playerName = name;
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
            return error ?? connectionError;
        },
        set error(message: string | null) {
            error = message;
        },
        get wsConnected() {
            return wsConnected;
        },
        handleNameSubmit,
        handleNameChange,
        requestName,
        cancelNameRequest,
        retry,
        goToLobby,
        goHome,
        initGamesManager
    };
}

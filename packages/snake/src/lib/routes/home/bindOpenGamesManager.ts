import { OpenGamesManager, type OpenGame } from '#lib/components/lobby/OpenGamesManager.js';

export type OpenGamesBindings = {
    manager: OpenGamesManager;
    destroy: () => void;
};

export type OpenGamesBindingHandlers = {
    onGames: (games: OpenGame[]) => void;
    onLoading: (loading: boolean) => void;
    onError: (error: string | null) => void;
    onWsConnected: (connected: boolean) => void;
};

export function bindOpenGamesManager(handlers: OpenGamesBindingHandlers): OpenGamesBindings {
    const manager = new OpenGamesManager();
    void manager.loadOpenGames();

    const unsubscribers = [
        manager.games.subscribe(handlers.onGames),
        manager.loading.subscribe(handlers.onLoading),
        manager.error.subscribe(handlers.onError),
        manager.wsConnected.subscribe(handlers.onWsConnected)
    ];

    return {
        manager,
        destroy() {
            for (const unsub of unsubscribers) {
                unsub();
            }
            manager.destroy();
        }
    };
}

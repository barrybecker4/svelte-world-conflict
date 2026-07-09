import {
    joinNamedSeatGame,
    loadNamedSeatGame,
    type GameUiPhase,
    type NamedSeatGame
} from 'multiplayer-framework/shared';
import type { ClientStorage } from 'multiplayer-framework/shared';

export type NamedSeatGameLoadedContext<TGame extends NamedSeatGame> = {
    game: TGame;
    uiPhase: GameUiPhase;
    previousUiPhase: GameUiPhase;
    silent: boolean;
};

export type NamedSeatGameRoomOptions<TGame extends NamedSeatGame> = {
    gameId: () => string;
    storage: ClientStorage;
    fetchGame: (slotIndex: number | null) => Promise<TGame>;
    joinGame: (gameId: string, playerName: string) => Promise<{ player: { slotIndex: number; name: string } }>;
    persistSlotOnNameMatch?: boolean;
    getErrorMessage?: (error: unknown) => string;
    onAfterLoad?: (ctx: NamedSeatGameLoadedContext<TGame>) => void;
};

export function useNamedSeatGameRoom<TGame extends NamedSeatGame>(options: NamedSeatGameRoomOptions<TGame>) {
    const {
        gameId,
        storage,
        fetchGame,
        joinGame,
        persistSlotOnNameMatch = false,
        getErrorMessage = error => (error instanceof Error ? error.message : 'Failed to load game'),
        onAfterLoad
    } = options;

    let uiPhase = $state<GameUiPhase>('loading');
    let game = $state<TGame | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let myPlayerName = $state<string | null>(null);
    let error = $state<string | null>(null);
    let joining = $state(false);
    let joinError = $state<string | null>(null);

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        if (uiPhase === 'waiting') return 'waiting';
        if (uiPhase === 'playing') return 'playing';
        return 'none';
    }

    async function loadGame(opts?: { silent?: boolean }) {
        const silent = opts?.silent === true;
        const previousUiPhase = uiPhase;
        if (!silent) {
            uiPhase = 'loading';
            error = null;
        }
        try {
            const result = await loadNamedSeatGame({
                gameId: gameId(),
                storage,
                fetchGame,
                currentUiPhase: uiPhase,
                silent,
                persistSlotOnNameMatch
            });

            if (result.kind === 'skip') return;
            if (result.kind === 'error') {
                if (!silent) {
                    error = result.message;
                    uiPhase = 'error';
                }
                return;
            }

            game = result.game;
            mySlotIndex = result.slotIndex;
            myPlayerName = result.myPlayerName;
            uiPhase = result.uiPhase;
            onAfterLoad?.({
                game: result.game,
                uiPhase: result.uiPhase,
                previousUiPhase,
                silent
            });
            return result;
        } catch (e) {
            if (!silent) {
                error = getErrorMessage(e);
                uiPhase = 'error';
            }
            return undefined;
        }
    }

    async function handleJoinFromDeepLink(name: string) {
        storage.savePlayerName(name);
        joining = true;
        joinError = null;
        try {
            const result = await joinNamedSeatGame(joinGame, storage, gameId(), name.trim());
            mySlotIndex = result.player.slotIndex;
            myPlayerName = result.player.name;
            await loadGame({ silent: true });
        } catch (e) {
            joinError = getErrorMessage(e) || 'Failed to join';
        } finally {
            joining = false;
        }
    }

    return {
        get uiPhase() {
            return uiPhase;
        },
        set uiPhase(phase: GameUiPhase) {
            uiPhase = phase;
        },
        get game() {
            return game;
        },
        set game(next: TGame | null) {
            game = next;
        },
        get mySlotIndex() {
            return mySlotIndex;
        },
        set mySlotIndex(slot: number | null) {
            mySlotIndex = slot;
        },
        get myPlayerName() {
            return myPlayerName;
        },
        get error() {
            return error;
        },
        set error(message: string | null) {
            error = message;
        },
        get joining() {
            return joining;
        },
        get joinError() {
            return joinError;
        },
        syncPollMode,
        loadGame,
        handleJoinFromDeepLink
    };
}

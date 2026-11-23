import { untrack } from 'svelte';
import type { PendingGameData, WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { WarfrontPlayMode } from '#lib/game/playMode.js';
import { applyLoadGameResult } from '#lib/routes/game/applyLoadGameResult.js';
import { loadGamePage } from '#lib/routes/game/loadGamePage.js';

export function useGamePageLoad(getGameId: () => string | undefined) {
    let gameState = $state<WarfrontState | null>(null);
    let pendingGame = $state<PendingGameData | null>(null);
    let playMode = $state<WarfrontPlayMode>('room');
    let rematchGameId = $state<string | undefined>(undefined);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let loadGeneration = 0;
    let lastEffectLoadId: string | undefined;

    $effect(() => {
        const id = getGameId();
        if (id === lastEffectLoadId) return;
        lastEffectLoadId = id;
        void loadForGameId(id);
    });

    async function loadForGameId(id: string | undefined, options: { showLoading?: boolean } = {}) {
        const generation = ++loadGeneration;
        const showLoading = options.showLoading ?? untrack(() => !gameState && !pendingGame);

        if (showLoading) {
            loading = true;
        }
        error = null;

        const result = await loadGamePage(id ?? '');
        if (generation !== loadGeneration) {
            return;
        }

        const applied = applyLoadGameResult(result);
        gameState = applied.gameState;
        pendingGame = applied.pendingGame;
        playMode = applied.playMode;
        rematchGameId = applied.rematchGameId;
        error = applied.error;
        loading = false;
    }

    function retry() {
        void loadForGameId(getGameId(), { showLoading: true });
    }

    function reloadQuiet() {
        void loadForGameId(getGameId(), { showLoading: false });
    }

    return {
        get gameState() {
            return gameState;
        },
        get pendingGame() {
            return pendingGame;
        },
        get playMode() {
            return playMode;
        },
        get rematchGameId() {
            return rematchGameId;
        },
        get loading() {
            return loading;
        },
        get error() {
            return error;
        },
        retry,
        reloadQuiet
    };
}

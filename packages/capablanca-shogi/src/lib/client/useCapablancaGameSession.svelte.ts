import { onMount } from 'svelte';
import { useWaitingRoomSync } from 'shared-ui';
import { createClientStorage } from 'multiplayer-framework/shared';
import { GameApiClient } from '#lib/GameApiClient.js';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import type { CSCState, GameRecord } from '#lib/game/types.js';
import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';

const storage = createClientStorage({ prefix: 'csc_' });

export type CapablancaPhase = 'loading' | 'waiting' | 'playing' | 'completed' | 'error';

export function useCapablancaGameSession(getGameId: () => string) {
    let phase = $state<CapablancaPhase>('loading');
    let game = $state<GameRecord | null>(null);
    let gameState = $state<CSCState | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let joining = $state(false);
    let joinError = $state<string | null>(null);

    const myPlayerName = $derived(
        game && mySlotIndex !== null
            ? game.players.find(p => p.slotIndex === mySlotIndex)?.name
            : (storage.loadPlayerName() ?? undefined)
    );

    const joinedCount = $derived(game?.players.filter(p => p.name).length ?? 0);

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        if (phase === 'waiting') return 'waiting';
        if (phase === 'playing') return 'playing';
        return 'none';
    }

    function handleWsGameUpdate(raw: CSCState & { status?: string }) {
        if (raw && typeof raw === 'object' && 'board' in raw) {
            const { status: _s, ...gs } = raw as CSCState & { status?: string };
            const newState = gs as CSCState;
            gameState = newState;
            if (phase === 'playing' && newState.phase === 'completed') {
                phase = 'completed';
                if (game) game = { ...game, status: 'COMPLETED', gameState: newState };
                audioSystem.playSound(SOUNDS.VICTORY);
            }
        }
    }

    useWaitingRoomSync<CSCState & { status?: string }>({
        gameId: getGameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (mySlotIndex !== null ? String(mySlotIndex) : undefined),
        enabled: () => phase === 'waiting' || phase === 'playing',
        pollMode: syncPollMode,
        fetchState: () => {
            void loadGame({ silent: true });
        },
        onGameUpdate: handleWsGameUpdate,
        onGameStarted: () => {
            void loadGame({ silent: true });
        },
        onConnectionChange: connected => {
            wsConnected = connected;
        }
    });

    const slotLabel = (idx: number) => (idx === 0 ? 'White' : 'Black');

    function getSlotInfo(slotIndex: number) {
        if (!game) return { type: 'disabled' as const, name: '', canJoin: false, color: '#6b7280' };
        const p = game.players.find(x => x.slotIndex === slotIndex);
        if (!p?.name) {
            return { type: 'open' as const, name: 'Empty', canJoin: false, color: '#10b981', isCurrentPlayer: false };
        }
        if (p.isAI) {
            return {
                type: 'ai' as const,
                name: p.name,
                canJoin: false,
                color: p.color,
                isCurrentPlayer: mySlotIndex === slotIndex
            };
        }
        if (slotIndex === (game.hostSlotIndex ?? 0)) {
            return {
                type: 'creator' as const,
                name: p.name,
                canJoin: false,
                color: p.color,
                isCurrentPlayer: mySlotIndex === slotIndex
            };
        }
        return {
            type: 'taken' as const,
            name: p.name,
            canJoin: false,
            color: p.color,
            isCurrentPlayer: mySlotIndex === slotIndex
        };
    }

    async function loadGame(opts?: { silent?: boolean }) {
        const silent = opts?.silent === true;
        const gameId = getGameId();
        if (!silent) {
            phase = 'loading';
            error = null;
        }
        try {
            const creator = storage.loadGameCreator(gameId);
            const api = new GameApiClient(gameId);
            const data = await api.getGameState();

            if (data.status === 'PENDING') {
                game = data;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'waiting';
                return;
            }
            if (data.status === 'ACTIVE') {
                game = data;
                gameState = data.gameState;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'playing';
                return;
            }
            if (data.status === 'COMPLETED') {
                game = data;
                gameState = data.gameState;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'completed';
                return;
            }
            if (!silent) {
                phase = 'error';
                error = `Unexpected status: ${data.status}`;
            }
        } catch (e) {
            if (!silent) {
                phase = 'error';
                error = e instanceof Error ? e.message : 'Failed to load game';
            }
        }
    }

    async function handleJoinFromDeepLink(name: string) {
        if (joining) return;
        joining = true;
        joinError = null;
        try {
            const gameId = getGameId();
            const result = await GameApiClient.joinGame(gameId, name);
            storage.savePlayerName(name);
            storage.saveGameCreator(gameId, {
                playerId: String(result.player.slotIndex),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name
            });
            await loadGame({ silent: true });
        } catch (e) {
            joinError = e instanceof Error ? e.message : 'Failed to join game';
        } finally {
            joining = false;
        }
    }

    onMount(() => {
        void loadGame();
    });

    return {
        storage,
        get phase() {
            return phase;
        },
        set phase(next: CapablancaPhase) {
            phase = next;
        },
        get game() {
            return game;
        },
        set game(next: GameRecord | null) {
            game = next;
        },
        get gameState() {
            return gameState;
        },
        set gameState(next: CSCState | null) {
            gameState = next;
        },
        get mySlotIndex() {
            return mySlotIndex;
        },
        get error() {
            return error;
        },
        set error(message: string | null) {
            error = message;
        },
        get wsConnected() {
            return wsConnected;
        },
        get joining() {
            return joining;
        },
        get joinError() {
            return joinError;
        },
        get myPlayerName() {
            return myPlayerName;
        },
        get joinedCount() {
            return joinedCount;
        },
        slotLabel,
        getSlotInfo,
        loadGame,
        handleJoinFromDeepLink
    };
}

export type CapablancaGameSession = ReturnType<typeof useCapablancaGameSession>;

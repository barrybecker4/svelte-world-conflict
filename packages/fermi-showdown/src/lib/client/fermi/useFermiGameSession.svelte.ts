import { onDestroy, onMount, untrack } from 'svelte';
import { goto } from '$app/navigation';
import { useWaitingRoomSync, useLoadSeqGuard, useRematchNavigation, playPath } from 'shared-ui';
import { createClientStorage } from 'multiplayer-framework/shared';
import { GameApiClient } from '#lib/GameApiClient.js';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import type { GameRecord, Submission } from '#lib/game/types.js';
import { audioSystem, SOUNDS, playSoundSafe } from '#lib/client/audio/index.js';
import { isFermiCountdownArmed } from '#lib/game/phases.js';
import {
    answeringDraftKey,
    fermiCountdownSecsLeft,
    fermiCountdownSessionKey,
    fermiSecsLeft,
    getFermiSlotInfo,
    measureQuestionLayoutWide,
    showStandaloneFooterQuit,
    type FermiUiPhase
} from './fermiPhaseUi';
import { fermiResyncDelayMs } from './fermiResync';

const storage = createClientStorage({ prefix: 'fermi_' });

export function useFermiGameSession(getGameId: () => string) {
    let uiPhase = $state<FermiUiPhase>('loading');
    let game = $state<GameRecord | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let tick = $state(0);
    let failedLoads = $state(0);

    let guess = $state(1000);
    let low = $state(100);
    let high = $state(10000);
    let reasoning = $state('');

    let tickId: ReturnType<typeof setInterval> | null = null;
    let countdownSoundSessionKey = '';
    let countdownSoundLastTick = -1;
    let countdownSoundPrevSecs: number | null = null;
    let showQuitConfirm = $state(false);
    let showInstructionsModal = $state(false);
    let joining = $state(false);
    let joinError = $state<string | null>(null);
    let rematchArriveSentForGameId = $state<string | null>(null);
    let lastAnsweringDraftKey: string | null = null;
    const { beginLoad, isCurrentLoad } = useLoadSeqGuard();

    let questionLayoutEl = $state<HTMLDivElement | null>(null);
    let questionImgEl = $state<HTMLImageElement | null>(null);
    let questionLayoutWide = $state(false);

    const isHost = $derived(game != null && mySlotIndex !== null && mySlotIndex === game.hostSlotIndex);
    const joinedCount = $derived(game?.players.filter(p => p.name).length ?? 0);

    const mySubmission = $derived.by(() => {
        if (game == null || mySlotIndex === null) return undefined;
        return game.fermi.submissions[String(mySlotIndex)] as Submission | { submitted?: boolean } | undefined;
    });

    const guessLocked = $derived.by(() => {
        const m = mySubmission;
        return !!(m && 'guess' in m);
    });

    const revealDwellDoneByMe = $derived.by(() => {
        if (game == null || mySlotIndex === null) return false;
        return game.fermi.revealDwellAck?.[String(mySlotIndex)] === true;
    });

    const readyToRevealDoneByMe = $derived.by(() => {
        if (game == null || mySlotIndex === null) return false;
        return game.fermi.readyToRevealAck?.[String(mySlotIndex)] === true;
    });

    const currentQuestionImageKey = $derived(
        game?.fermi.currentQuestion?.image ? `${game.fermi.currentQuestion.id}:${game.fermi.currentQuestion.image}` : ''
    );

    const myDisplayName = $derived.by(() => {
        if (game == null || mySlotIndex === null) return undefined;
        return game.players.find(p => p.slotIndex === mySlotIndex)?.name;
    });

    const standaloneFooterQuit = $derived.by(() => {
        if (game == null) return false;
        return showStandaloneFooterQuit(game, uiPhase, mySlotIndex, isHost);
    });

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        if (uiPhase === 'waiting') return 'waiting';
        if (uiPhase === 'playing' || uiPhase === 'completed') return 'playing';
        return 'none';
    }

    function syncDefaultsFromQuestion() {
        const q = game?.fermi.currentQuestion;
        if (!q) return;
        guess = Math.sqrt(q.axisMin * q.axisMax);
        low = q.axisMin;
        high = q.axisMax;
        reasoning = '';
    }

    async function loadGame(opts?: { silent?: boolean }) {
        const seq = beginLoad();
        const silent = opts?.silent === true;
        const gameId = getGameId();
        if (!silent) {
            uiPhase = 'loading';
            error = null;
        }
        try {
            const creator = storage.loadGameCreator(gameId);
            const slot = creator?.playerSlotIndex;
            const api = new GameApiClient(gameId);
            const data = await api.getGameState(slot ?? 0);
            if (!isCurrentLoad(seq)) return;
            failedLoads = 0;

            if (data.status === 'PENDING') {
                game = data;
                mySlotIndex = slot ?? null;
                lastAnsweringDraftKey = null;
                uiPhase = 'waiting';
                return;
            }
            if (data.status === 'ACTIVE') {
                game = data;
                mySlotIndex = slot ?? null;
                uiPhase = 'playing';
                const draftKey = answeringDraftKey(data);
                if (data.fermi.phase === 'ANSWERING' && data.fermi.currentQuestion) {
                    const mine = data.fermi.submissions[String(slot ?? -1)];
                    if (mine && 'guess' in mine) {
                        const m = mine as Submission;
                        guess = m.guess;
                        low = m.low;
                        high = m.high;
                        reasoning = m.reasoning ?? '';
                        lastAnsweringDraftKey = draftKey;
                    } else if (draftKey != null && draftKey !== lastAnsweringDraftKey) {
                        syncDefaultsFromQuestion();
                        lastAnsweringDraftKey = draftKey;
                    }
                } else {
                    lastAnsweringDraftKey = null;
                }
                return;
            }
            if (data.status === 'COMPLETED') {
                game = data;
                mySlotIndex = slot ?? null;
                lastAnsweringDraftKey = null;
                uiPhase = 'completed';
                return;
            }
            if (!silent) {
                error = `Unexpected status: ${data.status}`;
                uiPhase = 'error';
            }
        } catch (e) {
            if (!silent) {
                error = e instanceof Error ? e.message : 'Failed to load game';
                uiPhase = 'error';
            } else if (isCurrentLoad(seq)) {
                failedLoads++;
            }
        }
    }

    useWaitingRoomSync({
        gameId: getGameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (mySlotIndex !== null ? String(mySlotIndex) : undefined),
        enabled: () => uiPhase === 'playing' || uiPhase === 'completed',
        pollMode: syncPollMode,
        fetchState: () => {
            void loadGame({ silent: true });
        },
        onConnectionChange: connected => {
            wsConnected = connected;
        }
    });

    $effect(() => {
        const delay = fermiResyncDelayMs({ game, uiPhase, failedLoads, now: Date.now() });
        if (delay === null) return;
        const timer = setTimeout(() => void loadGame({ silent: true }), delay);
        return () => clearTimeout(timer);
    });

    async function handleSubmit() {
        if (mySlotIndex === null || !game) return;
        try {
            const api = new GameApiClient(getGameId());
            await api.submit({
                playerSlotIndex: mySlotIndex,
                guess,
                low,
                high,
                reasoning: reasoning.trim() || undefined
            });
            await loadGame({ silent: true });
        } catch (e) {
            error = e instanceof Error ? e.message : 'Submit failed';
        }
    }

    async function handleHostAdvance() {
        if (!isHost || mySlotIndex === null) return;
        try {
            const api = new GameApiClient(getGameId());
            await api.hostAdvance(mySlotIndex);
            await loadGame({ silent: true });
        } catch (e) {
            error = e instanceof Error ? e.message : 'Advance failed';
        }
    }

    async function handleRevealDwellDone() {
        if (mySlotIndex === null || !game) return;
        try {
            const api = new GameApiClient(getGameId());
            await api.revealDwellDone(mySlotIndex);
            await loadGame({ silent: true });
        } catch (e) {
            error = e instanceof Error ? e.message : 'Could not mark you ready to continue';
        }
    }

    async function handleReadyToReveal() {
        if (mySlotIndex === null || !game) return;
        try {
            const api = new GameApiClient(getGameId());
            await api.readyToReveal(mySlotIndex);
            await loadGame({ silent: true });
        } catch (e) {
            error = e instanceof Error ? e.message : 'Could not mark ready to reveal';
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

    function leaveToHome() {
        showQuitConfirm = false;
        goto('/');
    }

    const rematch = useRematchNavigation({
        createRematch: async () => {
            if (mySlotIndex === null) throw new Error('Not seated');
            const result = await new GameApiClient(getGameId()).rematch(mySlotIndex);
            return result.rematchGameId;
        },
        getRematchGameId: () => game?.rematchGameId,
        persistSeat: rematchId => {
            const slot = mySlotIndex;
            const seat = slot !== null ? game?.players.find(p => p.slotIndex === slot) : undefined;
            if (seat?.name.trim()) {
                storage.saveGameCreator(rematchId, {
                    playerId: String(seat.slotIndex),
                    playerSlotIndex: seat.slotIndex,
                    playerName: seat.name
                });
            }
        },
        gotoGame: rematchId => goto(playPath(rematchId)),
        afterEnter: async () => {
            rematchArriveSentForGameId = null;
            await loadGame();
        },
        onRematchLinked: rematchGameId => {
            if (game) game = { ...game, rematchGameId };
        }
    });

    async function announceRematchArrival(slot: number) {
        try {
            const result = await new GameApiClient(getGameId()).arrive(slot);
            if (result.game) game = result.game;
            await loadGame({ silent: true });
        } catch {
            rematchArriveSentForGameId = null;
            await loadGame({ silent: true });
        }
    }

    $effect(() => {
        const g = game;
        const slot = mySlotIndex;
        if (!g || uiPhase !== 'waiting' || slot === null) return;
        if (g.status !== 'PENDING') return;
        if (g.rematchArrivedSlots === undefined) return;
        if (rematchArriveSentForGameId === g.gameId) return;
        rematchArriveSentForGameId = g.gameId;
        void announceRematchArrival(slot);
    });

    function getSlotInfo(slotIndex: number) {
        if (!game) return { type: 'disabled' as const, name: '', canJoin: false, color: '#6b7280' };
        return getFermiSlotInfo(game, slotIndex, mySlotIndex);
    }

    function secsLeft() {
        return game ? fermiSecsLeft(game) : 0;
    }

    function remeasureQuestionLayout() {
        questionLayoutWide = measureQuestionLayoutWide(questionLayoutEl, questionImgEl);
    }

    $effect(() => {
        const currentTick = tick;
        const g = game;
        if (typeof window === 'undefined' || uiPhase !== 'playing' || !g || g.status !== 'ACTIVE') {
            countdownSoundSessionKey = '';
            countdownSoundLastTick = -1;
            countdownSoundPrevSecs = null;
            return;
        }
        if (!isFermiCountdownArmed(g)) {
            countdownSoundSessionKey = '';
            countdownSoundLastTick = -1;
            countdownSoundPrevSecs = null;
            return;
        }

        const sessionKey = fermiCountdownSessionKey(g);
        const sessionChanged = sessionKey !== countdownSoundSessionKey;
        if (sessionChanged) {
            countdownSoundSessionKey = sessionKey;
            countdownSoundPrevSecs = null;
        }
        if (!sessionChanged && currentTick === countdownSoundLastTick) return;

        countdownSoundLastTick = currentTick;
        const secs = fermiCountdownSecsLeft(g);
        if (secs > 0) {
            playSoundSafe(audioSystem, SOUNDS.COUNTDOWN_TICK);
            countdownSoundPrevSecs = secs;
            return;
        }
        if (countdownSoundPrevSecs !== null && countdownSoundPrevSecs > 0) {
            playSoundSafe(audioSystem, SOUNDS.TIME_UP);
        }
        countdownSoundPrevSecs = 0;
    });

    $effect(() => {
        void currentQuestionImageKey;
        untrack(() => {
            questionLayoutWide = false;
        });
    });

    $effect(() => {
        void currentQuestionImageKey;
        const img = questionImgEl;
        if (img?.complete && img.naturalWidth) {
            queueMicrotask(() => remeasureQuestionLayout());
        }
    });

    $effect(() => {
        const el = questionLayoutEl;
        if (!el || typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(() => remeasureQuestionLayout());
        ro.observe(el);
        return () => ro.disconnect();
    });

    onMount(() => {
        audioSystem.initializeAudio();
        void loadGame();
        tickId = setInterval(() => tick++, 1000);
    });

    onDestroy(() => {
        if (tickId) clearInterval(tickId);
    });

    return {
        storage,
        get uiPhase() {
            return uiPhase;
        },
        get game() {
            return game;
        },
        get mySlotIndex() {
            return mySlotIndex;
        },
        get error() {
            return error;
        },
        get wsConnected() {
            return wsConnected;
        },
        get tick() {
            return tick;
        },
        get guess() {
            return guess;
        },
        set guess(v: number) {
            guess = v;
        },
        get low() {
            return low;
        },
        set low(v: number) {
            low = v;
        },
        get high() {
            return high;
        },
        set high(v: number) {
            high = v;
        },
        get reasoning() {
            return reasoning;
        },
        set reasoning(v: string) {
            reasoning = v;
        },
        get showQuitConfirm() {
            return showQuitConfirm;
        },
        set showQuitConfirm(v: boolean) {
            showQuitConfirm = v;
        },
        get showInstructionsModal() {
            return showInstructionsModal;
        },
        set showInstructionsModal(v: boolean) {
            showInstructionsModal = v;
        },
        get joining() {
            return joining;
        },
        get joinError() {
            return joinError;
        },
        get questionLayoutEl() {
            return questionLayoutEl;
        },
        set questionLayoutEl(el: HTMLDivElement | null) {
            questionLayoutEl = el;
        },
        get questionImgEl() {
            return questionImgEl;
        },
        set questionImgEl(el: HTMLImageElement | null) {
            questionImgEl = el;
        },
        get questionLayoutWide() {
            return questionLayoutWide;
        },
        get isHost() {
            return isHost;
        },
        get joinedCount() {
            return joinedCount;
        },
        get guessLocked() {
            return guessLocked;
        },
        get revealDwellDoneByMe() {
            return revealDwellDoneByMe;
        },
        get readyToRevealDoneByMe() {
            return readyToRevealDoneByMe;
        },
        get myDisplayName() {
            return myDisplayName;
        },
        get standaloneFooterQuit() {
            return standaloneFooterQuit;
        },
        getSlotInfo,
        secsLeft,
        remeasureQuestionLayout,
        loadGame,
        handleSubmit,
        handleHostAdvance,
        handleRevealDwellDone,
        handleReadyToReveal,
        handleJoinFromDeepLink,
        leaveToHome,
        get rematchBusy() {
            return rematch.rematchBusy;
        },
        get rematchError() {
            return rematch.rematchError;
        },
        handleRematch: () => rematch.handleRematch(),
        handleJoinRematch: () => rematch.handleJoinRematch()
    };
}

export type FermiGameSession = ReturnType<typeof useFermiGameSession>;

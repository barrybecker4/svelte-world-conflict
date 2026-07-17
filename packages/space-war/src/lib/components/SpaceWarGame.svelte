<script lang="ts">
    import { onMount, onDestroy, untrack } from 'svelte';
    import { goto } from '$app/navigation';
    import { ConfirmationModal, ConnectionError, CollapsibleSidePanel, GameInstructionsModal } from 'shared-ui';
    import { logger } from 'multiplayer-framework/shared';
    import type { SpaceWarState, ShipControl } from '$lib/game/entities/gameTypes';
    import { NEUTRAL_SHIP_CONTROL } from '$lib/game/constants/shipControl';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { SpaceWarRoomWebSocketClient } from '$lib/client/websocket/SpaceWarRoomWebSocketClient';
    import { SpaceWarSyncClient, cloneGameState } from '$lib/client/sync/SpaceWarSyncClient';
    import { InputHandler } from '$lib/client/input/InputHandler';
    import { shouldApplyControlWhileDisabled } from '$lib/client/input/controlSubmit';
    import { isKeyboardInputBlocked } from '$lib/client/input/focusGate';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { VERSION } from '$lib/version';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import {
        computeStateUpdateEffects,
        connectSpaceWarRoom,
        formatCountdownText,
        isPlayerSpectating
    } from '$lib/client/gameSession/spaceWarSession';
    import {
        collectNewShipExplosionSpawns,
        collectPhotonImpactSpawns,
        collectPhaserFirerVisuals,
        buildPhaserVisual
    } from '$lib/game/rendering/effectSpawns';
    import { predictedShipAngleAfterRotation } from '$lib/game/simulation/shipPhysics';
    import type { PhaserFlashDisplay } from '$lib/game/simulation/phaserBeam';
    import type { ExplosionSpawn } from '$lib/game/rendering/drawExplosion';
    import type { ImpactSpawn } from '$lib/game/rendering/drawImpact';
    import ArenaCanvas from '$lib/components/arena/ArenaCanvas.svelte';
    import GameHUD from '$lib/components/arena/GameHUD.svelte';
    import GameInfoPanel from '$lib/components/GameInfoPanel.svelte';
    import MobileShipControls from '$lib/components/MobileShipControls.svelte';
    import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';
    import { stepZoom } from '$lib/client/camera/viewportZoom';

    const RESULT_OVERLAY_DELAY_MS = 1500;
    const ROOM_WORKER_INSTRUCTIONS =
        'To start the space war room worker, run from the repo root:\nnpm run dev -w space-war\nThen refresh this page.';

    interface Props {
        gameId: string;
        initialState: SpaceWarState;
    }

    let { gameId, initialState }: Props = $props();

    let latestState = $state<SpaceWarState>(untrack(() => cloneGameState(initialState)));
    let localSlotIndex = $state<number | null>(null);
    let showResultOverlay = $state(false);
    let showResignConfirmModal = $state(false);
    let showInstructionsModal = $state(false);
    let hasResigned = $state(false);
    let sidePanelOpen = $state(false);
    let isConnected = $state(false);
    let roomError = $state<string | null>(null);
    let phaserFlashes = $state<PhaserFlashDisplay[]>([]);
    let explosionSpawns = $state<ExplosionSpawn[]>([]);
    let impactSpawns = $state<ImpactSpawn[]>([]);
    const seenExplosionIds = new Set<string>();
    let lastSentControl: ShipControl = { ...NEUTRAL_SHIP_CONTROL };
    let localControl = $state<ShipControl>({ ...NEUTRAL_SHIP_CONTROL });
    let viewportZoom = $state(1);
    let windowFocused = $state(typeof document === 'undefined' ? true : document.hasFocus());
    let documentHidden = $state(typeof document === 'undefined' ? false : document.hidden);
    let warningInterval: ReturnType<typeof setInterval> | null = null;
    let resultDelayTimer: ReturnType<typeof setTimeout> | null = null;

    const roomClient = new SpaceWarRoomWebSocketClient();
    const syncClient = new SpaceWarSyncClient();
    const inputHandler = new InputHandler();

    const isSpectating = $derived(isPlayerSpectating(localSlotIndex, latestState.ships));
    const countdownText = $derived(formatCountdownText(latestState.phase, latestState.countdownTicksRemaining));
    const canControl = $derived(
        latestState.phase === 'playing' &&
            localSlotIndex !== null &&
            latestState.ships[localSlotIndex]?.alive &&
            (latestState.ships[localSlotIndex]?.respawnTicksRemaining ?? 0) <= 0 &&
            !hasResigned
    );
    const showFocusOverlay = $derived(
        latestState.phase === 'playing' &&
            localSlotIndex !== null &&
            !hasResigned &&
            isKeyboardInputBlocked(windowFocused, documentHidden)
    );
    const myPlayerName = $derived(
        localSlotIndex !== null ? latestState.players.find(p => p.slotIndex === localSlotIndex)?.name : undefined
    );

    const localPredictedAngle = $derived.by(() => {
        if (localSlotIndex === null) return null;
        const ship = latestState.ships[localSlotIndex];
        if (!ship) return null;
        return predictedShipAngleAfterRotation(ship, localControl.rotate);
    });

    function submitControl(control: ShipControl) {
        localControl = control;
        if (localSlotIndex === null || latestState.phase !== 'playing') return;
        if (control.rotate !== lastSentControl.rotate) {
            roomClient.submitAction({ type: 'rotate', slotIndex: localSlotIndex, direction: control.rotate });
        }
        if (control.thrust !== lastSentControl.thrust) {
            roomClient.submitAction({ type: 'thrust', slotIndex: localSlotIndex, active: control.thrust });
        }
        if (control.cloak !== lastSentControl.cloak) {
            roomClient.submitAction({ type: 'cloak', slotIndex: localSlotIndex, active: control.cloak });
        }
        if (control.shiftEnergy !== lastSentControl.shiftEnergy) {
            roomClient.submitAction({
                type: 'shiftEnergy',
                slotIndex: localSlotIndex,
                direction: control.shiftEnergy
            });
        }
        lastSentControl = { ...control };
    }

    function showPhaserFlashes(flashes: Omit<PhaserFlashDisplay, 'alpha'>[], impacts: ImpactSpawn[]) {
        if (flashes.length === 0) return;
        phaserFlashes = flashes.map(f => ({ ...f, alpha: 1 }));
        if (impacts.length > 0) {
            impactSpawns = [...impactSpawns, ...impacts];
        }
        setTimeout(() => (phaserFlashes = []), 100);
    }

    function firePhaserWithVisual() {
        if (localSlotIndex === null || latestState.phase !== 'playing') return;
        roomClient.submitAction({ type: 'firePhaser', slotIndex: localSlotIndex });
        const ship = latestState.ships[localSlotIndex];
        if (!ship) return;
        const angle = predictedShipAngleAfterRotation(ship, localControl.rotate);
        const visual = buildPhaserVisual(latestState, localSlotIndex, angle);
        if (visual) {
            showPhaserFlashes([visual.flash], visual.impact ? [visual.impact] : []);
        }
    }

    function stepViewportZoom(direction: 'in' | 'out') {
        viewportZoom = stepZoom(viewportZoom, direction);
    }

    function onZoomKey(e: KeyboardEvent) {
        if (e.repeat) return;
        if (e.key === '<' || e.key === ',') {
            stepViewportZoom('out');
            e.preventDefault();
        } else if (e.key === '>' || e.key === '.') {
            stepViewportZoom('in');
            e.preventDefault();
        }
    }

    function onWindowFocus() {
        windowFocused = true;
    }

    function onWindowBlur() {
        windowFocused = false;
    }

    function onVisibilityChange() {
        documentHidden = document.hidden;
        if (!document.hidden) {
            windowFocused = document.hasFocus();
        }
    }

    function resumeWindowFocus() {
        windowFocused = true;
        documentHidden = document.hidden;
        window.focus();
    }

    function scheduleResultOverlay() {
        if (resultDelayTimer) clearTimeout(resultDelayTimer);
        showResultOverlay = false;
        resultDelayTimer = setTimeout(() => {
            showResultOverlay = true;
            audioSystem.playSound(SOUNDS.VICTORY);
            resultDelayTimer = null;
        }, RESULT_OVERLAY_DELAY_MS);
    }

    function handleInputChange(change: {
        control: ShipControl;
        firePhaser: boolean;
        firePhoton: boolean;
        hyperspace: boolean;
    }) {
        if (localSlotIndex === null || latestState.phase !== 'playing') return;
        // Allow NEUTRAL releases while dead/disabled so lastSent edge state cannot stick
        // (same pattern as tank-battle). Active controls and fires still require canControl.
        if (!canControl && !shouldApplyControlWhileDisabled(change.control)) {
            return;
        }
        localControl = change.control;
        submitControl(change.control);
        if (!canControl) return;
        if (change.firePhaser) {
            firePhaserWithVisual();
        }
        if (change.firePhoton) {
            roomClient.submitAction({ type: 'firePhoton', slotIndex: localSlotIndex });
        }
        if (change.hyperspace) {
            roomClient.submitAction({ type: 'hyperspace', slotIndex: localSlotIndex });
        }
    }

    function handleAuthoritativeUpdate(newState: SpaceWarState, prev: SpaceWarState | null) {
        if (prev) {
            const newExplosions = collectNewShipExplosionSpawns(prev, newState, seenExplosionIds);
            const newImpacts = collectPhotonImpactSpawns(prev, newState);
            const phaserVisuals = collectPhaserFirerVisuals(prev, newState).filter(
                visual => visual.slotIndex !== localSlotIndex
            );
            if (phaserVisuals.length > 0) {
                showPhaserFlashes(
                    phaserVisuals.map(v => v.flash),
                    phaserVisuals.flatMap(v => (v.impact ? [v.impact] : []))
                );
            }
            if (newExplosions.length > 0 || newImpacts.length > 0) {
                explosionSpawns = [...explosionSpawns, ...newExplosions];
                impactSpawns = [...impactSpawns, ...newImpacts];
            }
        }
        latestState = newState;
        if (!prev) {
            if (newState.phase === 'finished') {
                scheduleResultOverlay();
            }
            return;
        }
        const effects = computeStateUpdateEffects(prev, newState, localSlotIndex);
        if (effects.playPhaserSound) audioSystem.playSound(SOUNDS.PHASER);
        if (effects.playPhotonSound) audioSystem.playSound(SOUNDS.PHOTON);
        if (effects.playExplosionSound) audioSystem.playSound(SOUNDS.EXPLOSION);
        if (effects.playHitSound) audioSystem.playSound(SOUNDS.HIT);
        if (effects.playHyperspaceSound) audioSystem.playSound(SOUNDS.HYPERSPACE);
        if (effects.playWarningSound) audioSystem.playSound(SOUNDS.WARNING);
        if (effects.justFinished) {
            scheduleResultOverlay();
        }
    }

    onMount(async () => {
        const creator = loadGameCreator(gameId);
        if (creator) localSlotIndex = creator.playerSlotIndex;

        await audioSystem.enable();

        if (initialState.phase === 'finished') {
            showResultOverlay = true;
        }

        syncClient.onStateChange((newState, prev) => handleAuthoritativeUpdate(newState, prev));
        syncClient.reset(initialState);

        roomClient.onGameSnapshot(msg => syncClient.applySnapshot(msg.gameState, msg.seq, msg.lastUpdateAt));
        roomClient.onGameAction(async msg => {
            const applied = syncClient.applyAction(msg.seq, msg.action, msg.lastUpdateAt);
            if (!applied) {
                await syncClient.resyncFromRoom(
                    id =>
                        GameApiClient.getGame(id) as Promise<{
                            gameState?: SpaceWarState;
                            lastUpdateAt?: number;
                        } | null>,
                    gameId
                );
            }
        });
        roomClient.onConnectionChange(connected => {
            isConnected = connected;
            if (connected) roomError = null;
        });

        const connectResult = await connectSpaceWarRoom({
            gameId,
            localSlotIndex,
            loadGame: GameApiClient.getGame.bind(GameApiClient),
            connectRoom: roomClient.connect.bind(roomClient),
            isRoomConnected: () => roomClient.isConnected()
        });
        if (connectResult.roomError) {
            roomError = connectResult.roomError;
            logger.error('[SpaceWarGame]', roomError);
        }

        inputHandler.setUnlockCallback(() => audioSystem.unlockFromUserGesture());
        inputHandler.start(handleInputChange);
        window.addEventListener('keydown', onZoomKey);
        window.addEventListener('focus', onWindowFocus);
        window.addEventListener('blur', onWindowBlur);
        document.addEventListener('visibilitychange', onVisibilityChange);
        windowFocused = document.hasFocus();
        documentHidden = document.hidden;
        roomClient.startPingInterval();

        warningInterval = setInterval(() => {
            if (localSlotIndex === null) return;
            const ship = latestState.ships[localSlotIndex];
            if (!ship) return;
            if (
                ship.weaponEnergy < SPACE_WAR_CONSTANTS.LOW_ENERGY_WARNING_THRESHOLD ||
                ship.shieldEnergy < SPACE_WAR_CONSTANTS.LOW_SHIELD_WARNING_THRESHOLD
            ) {
                audioSystem.playSound(SOUNDS.WARNING);
            }
        }, 2000);
    });

    onDestroy(() => {
        if (warningInterval) clearInterval(warningInterval);
        if (resultDelayTimer) clearTimeout(resultDelayTimer);
        window.removeEventListener('keydown', onZoomKey);
        window.removeEventListener('focus', onWindowFocus);
        window.removeEventListener('blur', onWindowBlur);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        inputHandler.stop();
        roomClient.disconnect();
    });

    $effect(() => {
        const enabled = !!canControl;
        inputHandler.setEnabled(enabled);
        if (!enabled) {
            lastSentControl = { ...NEUTRAL_SHIP_CONTROL };
            localControl = { ...NEUTRAL_SHIP_CONTROL };
        }
    });

    function handleNewGame() {
        audioSystem.playSound(SOUNDS.CLICK);
        roomClient.disconnect();
        goto('/');
    }

    async function handleConfirmResign() {
        if (localSlotIndex === null) {
            showResignConfirmModal = false;
            return;
        }
        try {
            await GameApiClient.resign(gameId, localSlotIndex);
            hasResigned = true;
            lastSentControl = { ...NEUTRAL_SHIP_CONTROL };
        } catch (error) {
            logger.error('[SpaceWarGame] Failed to resign:', error);
        } finally {
            showResignConfirmModal = false;
        }
    }
</script>

{#if roomError}
    <div class="room-error-container" data-testid="room-error">
        <ConnectionError errorMessage={roomError} instructions={ROOM_WORKER_INSTRUCTIONS} />
    </div>
{:else}
    <div class="game-container" data-testid="game-interface">
        <CollapsibleSidePanel bind:open={sidePanelOpen}>
            {#snippet panel()}
                <GameInfoPanel
                    gameState={latestState}
                    {localSlotIndex}
                    {isSpectating}
                    {hasResigned}
                    {isConnected}
                    {countdownText}
                    onNewGame={handleNewGame}
                    onResign={localSlotIndex !== null ? () => (showResignConfirmModal = true) : undefined}
                    onLeave={handleNewGame}
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructionsModal = true;
                    }}
                />
            {/snippet}
            {#snippet main()}
                <div class="arena-area">
                    <ArenaCanvas
                        gameState={latestState}
                        {localSlotIndex}
                        {localPredictedAngle}
                        {phaserFlashes}
                        {explosionSpawns}
                        {impactSpawns}
                        zoom={viewportZoom}
                    />
                    <GameHUD gameState={latestState} {localSlotIndex} {countdownText} bind:showResultOverlay />
                    {#if showFocusOverlay}
                        <button
                            type="button"
                            class="focus-overlay"
                            data-testid="focus-overlay"
                            onclick={resumeWindowFocus}
                        >
                            <span class="focus-overlay-title">Click to resume controls</span>
                            <span class="focus-overlay-hint"
                                >Window lost focus (e.g. OBS Start Recording). Click here, then fly.</span
                            >
                        </button>
                    {/if}
                    <MobileShipControls
                        disabled={!canControl}
                        cloakActive={localControl.cloak}
                        zoom={viewportZoom}
                        onZoomIn={() => stepViewportZoom('in')}
                        onZoomOut={() => stepViewportZoom('out')}
                        onControl={submitControl}
                        onFirePhaser={firePhaserWithVisual}
                        onFirePhoton={() =>
                            localSlotIndex !== null &&
                            roomClient.submitAction({ type: 'firePhoton', slotIndex: localSlotIndex })}
                        onHyperspace={() =>
                            localSlotIndex !== null &&
                            roomClient.submitAction({ type: 'hyperspace', slotIndex: localSlotIndex })}
                    />
                </div>
            {/snippet}
        </CollapsibleSidePanel>
    </div>
{/if}

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Space War"
        userName={myPlayerName}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    />
{/if}

<ConfirmationModal
    isOpen={showResignConfirmModal}
    title="Resign from battle?"
    message="You will forfeit this match."
    confirmText="Resign"
    onconfirm={handleConfirmResign}
    oncancel={() => (showResignConfirmModal = false)}
/>

<div class="version">v{VERSION}</div>

<style>
    .game-container {
        height: 100dvh;
        display: flex;
        flex-direction: column;
    }
    .arena-area {
        position: relative;
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
    }
    .focus-overlay {
        position: absolute;
        inset: 0;
        z-index: 4;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        margin: 0;
        border: none;
        padding: 1.5rem;
        background: rgba(2, 6, 23, 0.72);
        color: var(--text-primary);
        cursor: pointer;
        -webkit-user-select: none;
        user-select: none;
    }
    .focus-overlay:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: -4px;
    }
    .focus-overlay-title {
        font-size: 1.25rem;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--game-accent-soft);
    }
    .focus-overlay-hint {
        max-width: 22rem;
        font-size: 0.85rem;
        color: var(--text-secondary);
        text-align: center;
    }
    .room-error-container {
        padding: 2rem;
        max-width: 40rem;
        margin: 0 auto;
    }
    .version {
        position: fixed;
        bottom: 0.25rem;
        right: 0.5rem;
        font-size: 0.65rem;
        color: var(--text-secondary);
        opacity: 0.5;
    }
</style>

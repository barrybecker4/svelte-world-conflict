<script lang="ts">
    import { onMount, onDestroy, untrack } from 'svelte';
    import { goto } from '$app/navigation';
    import { ConfirmationModal, ConnectionError, CollapsibleSidePanel } from 'shared-ui';
    import { logger } from 'multiplayer-framework/shared';
    import type { SpaceWarState, ShipControl } from '$lib/game/entities/gameTypes';
    import { NEUTRAL_SHIP_CONTROL } from '$lib/game/constants/shipControl';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { SpaceWarRoomWebSocketClient } from '$lib/client/websocket/SpaceWarRoomWebSocketClient';
    import { SpaceWarSyncClient, cloneGameState } from '$lib/client/sync/SpaceWarSyncClient';
    import { InputHandler } from '$lib/client/input/InputHandler';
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
        collectPhotonImpactSpawns
    } from '$lib/game/rendering/effectSpawns';
    import type { ExplosionSpawn } from '$lib/game/rendering/drawExplosion';
    import type { ImpactSpawn } from '$lib/game/rendering/drawImpact';
    import ArenaCanvas from '$lib/components/arena/ArenaCanvas.svelte';
    import GameHUD from '$lib/components/arena/GameHUD.svelte';
    import GameInfoPanel from '$lib/components/GameInfoPanel.svelte';
    import MobileShipControls from '$lib/components/MobileShipControls.svelte';

    const ROOM_WORKER_INSTRUCTIONS =
        'To start the space war room worker, run from the repo root:\nnpm run dev -w space-war\nThen refresh this page.';

    interface Props {
        gameId: string;
        initialState: SpaceWarState;
    }

    let { gameId, initialState }: Props = $props();

    let latestState = $state<SpaceWarState>(untrack(() => cloneGameState(initialState)));
    let localSlotIndex = $state<number | null>(null);
    let showResignConfirmModal = $state(false);
    let hasResigned = $state(false);
    let sidePanelOpen = $state(false);
    let isConnected = $state(false);
    let roomError = $state<string | null>(null);
    let phaserFlash = $state<{ x: number; y: number; angle: number; range: number; alpha: number } | null>(null);
    let explosionSpawns = $state<ExplosionSpawn[]>([]);
    let impactSpawns = $state<ImpactSpawn[]>([]);
    const seenExplosionIds = new Set<string>();
    let lastSentControl: ShipControl = { ...NEUTRAL_SHIP_CONTROL };
    let warningInterval: ReturnType<typeof setInterval> | null = null;

    const roomClient = new SpaceWarRoomWebSocketClient();
    const syncClient = new SpaceWarSyncClient();
    const inputHandler = new InputHandler();

    const isSpectating = $derived(isPlayerSpectating(localSlotIndex, latestState.ships));
    const countdownText = $derived(
        formatCountdownText(latestState.phase, latestState.countdownTicksRemaining)
    );
    const canControl = $derived(
        latestState.phase === 'playing' &&
        localSlotIndex !== null &&
        latestState.ships[localSlotIndex]?.alive &&
        (latestState.ships[localSlotIndex]?.respawnTicksRemaining ?? 0) <= 0 &&
        !hasResigned
    );

    function submitControl(control: ShipControl) {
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

    function handleInputChange(change: {
        control: ShipControl;
        firePhaser: boolean;
        firePhoton: boolean;
        hyperspace: boolean;
    }) {
        if (localSlotIndex === null || latestState.phase !== 'playing') return;
        if (!canControl) return;
        submitControl(change.control);
        if (change.firePhaser) {
            roomClient.submitAction({ type: 'firePhaser', slotIndex: localSlotIndex });
            const ship = latestState.ships[localSlotIndex];
            if (ship) {
                phaserFlash = {
                    x: ship.x,
                    y: ship.y,
                    angle: ship.angle,
                    range: latestState.gameplaySettings.phaserRange,
                    alpha: 1
                };
                setTimeout(() => (phaserFlash = null), 100);
            }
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
            if (newExplosions.length > 0 || newImpacts.length > 0) {
                explosionSpawns = [...explosionSpawns, ...newExplosions];
                impactSpawns = [...impactSpawns, ...newImpacts];
            }
        }
        latestState = newState;
        if (!prev) return;
        const effects = computeStateUpdateEffects(prev, newState, localSlotIndex);
        if (effects.playPhaserSound) audioSystem.playSound(SOUNDS.PHASER);
        if (effects.playPhotonSound) audioSystem.playSound(SOUNDS.PHOTON);
        if (effects.playExplosionSound) audioSystem.playSound(SOUNDS.EXPLOSION);
        if (effects.playHitSound) audioSystem.playSound(SOUNDS.HIT);
        if (effects.playHyperspaceSound) audioSystem.playSound(SOUNDS.HYPERSPACE);
        if (effects.playWarningSound) audioSystem.playSound(SOUNDS.WARNING);
        if (effects.justFinished) audioSystem.playSound(SOUNDS.VICTORY);
    }

    onMount(async () => {
        const creator = loadGameCreator(gameId);
        if (creator) localSlotIndex = creator.playerSlotIndex;

        await audioSystem.enable();

        syncClient.onStateChange((newState, prev) => handleAuthoritativeUpdate(newState, prev));
        syncClient.reset(initialState);

        roomClient.onGameSnapshot(msg => syncClient.applySnapshot(msg.gameState, msg.seq, msg.lastUpdateAt));
        roomClient.onGameAction(async msg => {
            const applied = syncClient.applyAction(msg.seq, msg.action, msg.lastUpdateAt);
            if (!applied) {
                await syncClient.resyncFromRoom(
                    id => GameApiClient.getGame(id) as Promise<{ gameState?: SpaceWarState; lastUpdateAt?: number } | null>,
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
        inputHandler.stop();
        roomClient.disconnect();
    });

    $effect(() => {
        inputHandler.setEnabled(!!canControl);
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
                />
            {/snippet}
            {#snippet main()}
                <div class="arena-area">
                    <ArenaCanvas
                        gameState={latestState}
                        {localSlotIndex}
                        {phaserFlash}
                        {explosionSpawns}
                        {impactSpawns}
                    />
                    <div class="hud-overlay">
                        <GameHUD gameState={latestState} {localSlotIndex} {countdownText} />
                    </div>
                    <MobileShipControls
                        disabled={!canControl}
                        onControl={submitControl}
                        onFirePhaser={() => localSlotIndex !== null && roomClient.submitAction({ type: 'firePhaser', slotIndex: localSlotIndex })}
                        onFirePhoton={() => localSlotIndex !== null && roomClient.submitAction({ type: 'firePhoton', slotIndex: localSlotIndex })}
                        onHyperspace={() => localSlotIndex !== null && roomClient.submitAction({ type: 'hyperspace', slotIndex: localSlotIndex })}
                    />
                </div>
            {/snippet}
        </CollapsibleSidePanel>
    </div>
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
    .hud-overlay {
        position: absolute;
        top: 0.75rem;
        right: 0.75rem;
        z-index: 2;
        pointer-events: none;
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

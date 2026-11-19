<script lang="ts">
    import type { ShipControl } from '#lib/game/entities/gameTypes.js';
    import type { RotateDirection, ShiftEnergyDirection } from '#lib/game/actions/types.js';
    import { NEUTRAL_SHIP_CONTROL } from '#lib/game/constants/shipControl.js';
    import ViewportZoomControls from '#lib/components/arena/ViewportZoomControls.svelte';

    interface Props {
        disabled?: boolean;
        cloakActive?: boolean;
        zoom?: number;
        onZoomIn?: () => void;
        onZoomOut?: () => void;
        onControl: (control: ShipControl) => void;
        onFirePhaser: () => void;
        onFirePhoton: () => void;
        onHyperspace: () => void;
        /** Pointer down/up — use audioSystem.unlockFromPointerEvent for iOS. */
        onPointerUnlock?: (e: PointerEvent) => void;
        /** Click/tap activate — use audioSystem.unlockFromUserGesture for iOS. */
        onGestureUnlock?: () => void;
    }

    let {
        disabled = false,
        cloakActive = false,
        zoom = 1,
        onZoomIn = () => {},
        onZoomOut = () => {},
        onControl,
        onFirePhaser,
        onFirePhoton,
        onHyperspace,
        onPointerUnlock,
        onGestureUnlock
    }: Props = $props();

    let rotate: RotateDirection = $state('straight');
    let thrust = $state(false);
    let cloak = $state(false);
    let shiftEnergy: ShiftEnergyDirection = $state('none');
    let prevDisabled = false;

    $effect(() => {
        if (disabled) {
            if (!prevDisabled) {
                rotate = 'straight';
                thrust = false;
                cloak = false;
                shiftEnergy = 'none';
                // Release held controls on disable (death/respawn). pointerup is often lost
                // when the button becomes disabled mid-hold.
                onControl({ ...NEUTRAL_SHIP_CONTROL });
            }
            prevDisabled = true;
            return;
        }
        prevDisabled = false;
        cloak = cloakActive;
    });

    function emit() {
        onControl({ rotate, thrust, cloak, shiftEnergy });
    }

    function holdDown(e: PointerEvent, apply: () => void) {
        if (disabled) return;
        e.preventDefault();
        onPointerUnlock?.(e);
        apply();
        emit();
    }

    function holdUp(e: PointerEvent, apply: () => void) {
        e.preventDefault();
        onPointerUnlock?.(e);
        apply();
        emit();
    }

    function toggleCloak() {
        if (disabled) return;
        onGestureUnlock?.();
        cloak = !cloak;
        emit();
    }
</script>

<div class="mobile-controls" data-testid="mobile-controls">
    <div class="control-rows">
        <div class="weapon-row">
            <button
                type="button"
                {disabled}
                onclick={() => {
                    onGestureUnlock?.();
                    onFirePhaser();
                }}
                data-testid="mobile-phaser">Phaser</button
            >
            <button
                type="button"
                class:active={cloak}
                {disabled}
                aria-pressed={cloak}
                onclick={toggleCloak}
                data-testid="mobile-cloak">Cloak</button
            >
            <button
                type="button"
                {disabled}
                onclick={() => {
                    onGestureUnlock?.();
                    onFirePhoton();
                }}
                data-testid="mobile-photon">Photon</button
            >
        </div>
        <div class="move-row">
            <button
                type="button"
                {disabled}
                onpointerdown={e =>
                    holdDown(e, () => {
                        rotate = 'left';
                    })}
                onpointerup={e =>
                    holdUp(e, () => {
                        rotate = 'straight';
                    })}
                onpointercancel={e =>
                    holdUp(e, () => {
                        rotate = 'straight';
                    })}
                onpointerleave={e =>
                    holdUp(e, () => {
                        rotate = 'straight';
                    })}
                data-testid="mobile-left">Left</button
            >
            <button
                type="button"
                {disabled}
                onpointerdown={e =>
                    holdDown(e, () => {
                        thrust = true;
                    })}
                onpointerup={e =>
                    holdUp(e, () => {
                        thrust = false;
                    })}
                onpointercancel={e =>
                    holdUp(e, () => {
                        thrust = false;
                    })}
                onpointerleave={e =>
                    holdUp(e, () => {
                        thrust = false;
                    })}
                data-testid="mobile-thrust">Thrust</button
            >
            <button
                type="button"
                {disabled}
                onpointerdown={e =>
                    holdDown(e, () => {
                        rotate = 'right';
                    })}
                onpointerup={e =>
                    holdUp(e, () => {
                        rotate = 'straight';
                    })}
                onpointercancel={e =>
                    holdUp(e, () => {
                        rotate = 'straight';
                    })}
                onpointerleave={e =>
                    holdUp(e, () => {
                        rotate = 'straight';
                    })}
                data-testid="mobile-right">Right</button
            >
        </div>
        <div class="utility-row">
            <button
                type="button"
                {disabled}
                onpointerdown={e =>
                    holdDown(e, () => {
                        shiftEnergy = 'toWeapon';
                    })}
                onpointerup={e =>
                    holdUp(e, () => {
                        shiftEnergy = 'none';
                    })}
                onpointercancel={e =>
                    holdUp(e, () => {
                        shiftEnergy = 'none';
                    })}
                onpointerleave={e =>
                    holdUp(e, () => {
                        shiftEnergy = 'none';
                    })}
                data-testid="mobile-weapon">Weapon+</button
            >
            <button
                type="button"
                {disabled}
                onclick={() => {
                    onGestureUnlock?.();
                    onHyperspace();
                }}
                data-testid="mobile-hyperspace">Hyperspace</button
            >
            <button
                type="button"
                {disabled}
                onpointerdown={e =>
                    holdDown(e, () => {
                        shiftEnergy = 'toShield';
                    })}
                onpointerup={e =>
                    holdUp(e, () => {
                        shiftEnergy = 'none';
                    })}
                onpointercancel={e =>
                    holdUp(e, () => {
                        shiftEnergy = 'none';
                    })}
                onpointerleave={e =>
                    holdUp(e, () => {
                        shiftEnergy = 'none';
                    })}
                data-testid="mobile-shield">Shield+</button
            >
        </div>
    </div>
    <div class="zoom-column">
        <ViewportZoomControls {zoom} {onZoomIn} {onZoomOut} />
    </div>
</div>

<style>
    .mobile-controls {
        display: none;
        flex-direction: row;
        align-items: stretch;
        gap: 0.5rem;
        padding: 0.5rem;
        background: rgba(15, 23, 42, 0.9);
        touch-action: manipulation;
        -webkit-user-select: none;
        user-select: none;
        -webkit-touch-callout: none;
    }
    @media (pointer: coarse) {
        .mobile-controls {
            display: flex;
        }
    }
    .control-rows {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        min-width: 0;
    }
    .zoom-column {
        flex-shrink: 0;
        display: flex;
        align-items: center;
    }
    .weapon-row,
    .move-row,
    .utility-row {
        display: flex;
        gap: 0.5rem;
        justify-content: center;
    }
    button {
        min-width: 4rem;
        min-height: 2.75rem;
        border-radius: 8px;
        border: 1px solid rgba(34, 211, 238, 0.3);
        background: rgba(30, 41, 59, 0.9);
        color: var(--text-primary);
        font-size: 0.75rem;
        -webkit-user-select: none;
        user-select: none;
        -webkit-touch-callout: none;
        touch-action: manipulation;
    }
    button.active {
        border-color: var(--game-accent);
        background: rgba(34, 211, 238, 0.2);
        box-shadow: 0 0 8px rgba(34, 211, 238, 0.3);
    }
    button:disabled {
        opacity: 0.4;
    }
</style>

<script lang="ts">
    import type { ShipControl } from '$lib/game/entities/gameTypes';
    import type { RotateDirection, ShiftEnergyDirection } from '$lib/game/actions/types';

    interface Props {
        disabled?: boolean;
        onControl: (control: ShipControl) => void;
        onFirePhaser: () => void;
        onFirePhoton: () => void;
        onHyperspace: () => void;
    }

    let { disabled = false, onControl, onFirePhaser, onFirePhoton, onHyperspace }: Props = $props();

    let rotate: RotateDirection = $state('straight');
    let thrust = $state(false);
    let cloak = $state(false);
    let shiftEnergy: ShiftEnergyDirection = $state('none');

    function emit() {
        if (disabled) return;
        onControl({ rotate, thrust, cloak, shiftEnergy });
    }
</script>

<div class="mobile-controls" data-testid="mobile-controls">
    <div class="weapon-row">
        <button type="button" disabled={disabled} onclick={onFirePhaser} data-testid="mobile-phaser">Q Phaser</button>
        <button type="button" disabled={disabled} onclick={() => { cloak = !cloak; emit(); }} data-testid="mobile-cloak">W Cloak</button>
        <button type="button" disabled={disabled} onclick={onFirePhoton} data-testid="mobile-photon">E Photon</button>
    </div>
    <div class="move-row">
        <button type="button" disabled={disabled} onpointerdown={() => { rotate = 'left'; emit(); }} onpointerup={() => { rotate = 'straight'; emit(); }} data-testid="mobile-left">A</button>
        <button type="button" disabled={disabled} onpointerdown={() => { thrust = true; emit(); }} onpointerup={() => { thrust = false; emit(); }} data-testid="mobile-thrust">S</button>
        <button type="button" disabled={disabled} onpointerdown={() => { rotate = 'right'; emit(); }} onpointerup={() => { rotate = 'straight'; emit(); }} data-testid="mobile-right">D</button>
    </div>
    <div class="utility-row">
        <button type="button" disabled={disabled} onpointerdown={() => { shiftEnergy = 'toWeapon'; emit(); }} onpointerup={() => { shiftEnergy = 'none'; emit(); }} data-testid="mobile-weapon">Z</button>
        <button type="button" disabled={disabled} onclick={onHyperspace} data-testid="mobile-hyperspace">X</button>
        <button type="button" disabled={disabled} onpointerdown={() => { shiftEnergy = 'toShield'; emit(); }} onpointerup={() => { shiftEnergy = 'none'; emit(); }} data-testid="mobile-shield">C</button>
    </div>
</div>

<style>
    .mobile-controls {
        display: none;
        flex-direction: column;
        gap: 0.5rem;
        padding: 0.5rem;
        background: rgba(15, 23, 42, 0.9);
    }
    @media (pointer: coarse) {
        .mobile-controls { display: flex; }
    }
    .weapon-row, .move-row, .utility-row {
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
        touch-action: manipulation;
    }
    button:disabled { opacity: 0.4; }
</style>

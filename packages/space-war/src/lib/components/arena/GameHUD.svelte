<script lang="ts">
    import type { SpaceWarState } from '$lib/game/entities/gameTypes';
    import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';
    import {
        formatCountdownText,
        formatMatchTimeRemaining,
        formatRespawnCountdown
    } from '$lib/client/gameSession/spaceWarSession';

    interface Props {
        gameState: SpaceWarState;
        localSlotIndex: number | null;
        countdownText?: string;
    }

    let { gameState, localSlotIndex, countdownText = '' }: Props = $props();

    const myShip = $derived(localSlotIndex !== null ? gameState.ships[localSlotIndex] : null);
    const myPlayer = $derived(
        localSlotIndex !== null ? gameState.players.find(p => p.slotIndex === localSlotIndex) : null
    );

    const matchTime = $derived(formatMatchTimeRemaining(gameState.matchTicksRemaining));
    const countdown = $derived(countdownText || formatCountdownText(gameState.phase, gameState.countdownTicksRemaining));

    const respawnText = $derived(
        myShip && myShip.respawnTicksRemaining > 0
            ? formatRespawnCountdown(myShip.respawnTicksRemaining)
            : null
    );

    const lowWeapon = $derived(
        myShip && myShip.weaponEnergy < SPACE_WAR_CONSTANTS.LOW_ENERGY_WARNING_THRESHOLD
    );
    const lowShield = $derived(
        myShip && myShip.shieldEnergy < SPACE_WAR_CONSTANTS.LOW_SHIELD_WARNING_THRESHOLD
    );
</script>

<div class="hud" data-testid="game-hud">
    {#if gameState.phase === 'countdown'}
        <div class="countdown" data-testid="countdown">{countdown}</div>
    {/if}

    <div class="hud-row">
        <span class="label">Time</span>
        <span class="value" data-testid="match-time">{matchTime}</span>
    </div>

    {#if myPlayer}
        <div class="hud-row">
            <span class="label">Kills / Deaths</span>
            <span class="value" data-testid="kills-deaths">{myPlayer.kills} / {myPlayer.deaths}</span>
        </div>
    {/if}

    {#if respawnText}
        <div class="respawn" data-testid="respawn-countdown">Respawn in {respawnText}</div>
    {/if}

    {#if myShip && myShip.alive && myShip.respawnTicksRemaining <= 0}
        <div class="bars">
            <div class="bar-row" class:warning={lowWeapon}>
                <span>Weapon</span>
                <div class="bar"><div class="fill weapon" style="width: {(myShip.weaponEnergy / myShip.weaponCapacity) * 100}%"></div></div>
                <span>{Math.round(myShip.weaponEnergy)}/{Math.round(myShip.weaponCapacity)}</span>
            </div>
            <div class="bar-row" class:warning={lowShield}>
                <span>Shield</span>
                <div class="bar"><div class="fill shield" style="width: {(myShip.shieldEnergy / myShip.shieldCapacity) * 100}%"></div></div>
                <span>{Math.round(myShip.shieldEnergy)}/{Math.round(myShip.shieldCapacity)}</span>
            </div>
        </div>
    {/if}

    {#if gameState.phase === 'finished' && gameState.winnerId !== undefined}
        {@const winner = gameState.players.find(p => p.slotIndex === gameState.winnerId)}
        <div class="winner" data-testid="winner-banner">
            {winner?.name ?? 'Unknown'} wins!
        </div>
    {/if}
</div>

<style>
    .hud {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        padding: 0.75rem;
        background: rgba(15, 23, 42, 0.85);
        border-radius: 8px;
        font-size: 0.85rem;
        min-width: 10rem;
    }
    .countdown {
        font-size: 2rem;
        font-weight: 700;
        text-align: center;
        color: var(--game-accent);
    }
    .hud-row {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
    }
    .label { color: var(--text-secondary); }
    .value { color: var(--game-accent); font-variant-numeric: tabular-nums; }
    .respawn {
        text-align: center;
        color: #fbbf24;
        font-weight: 600;
    }
    .bars { display: flex; flex-direction: column; gap: 0.35rem; }
    .bar-row {
        display: grid;
        grid-template-columns: 3.5rem 1fr 3rem;
        align-items: center;
        gap: 0.35rem;
        font-size: 0.75rem;
    }
    .bar-row.warning { color: #f87171; }
    .bar {
        height: 6px;
        background: rgba(255,255,255,0.1);
        border-radius: 3px;
        overflow: hidden;
    }
    .fill { height: 100%; transition: width 0.1s; }
    .fill.weapon { background: #60a5fa; }
    .fill.shield { background: #34d399; }
    .winner {
        text-align: center;
        font-weight: 700;
        color: var(--game-accent);
        margin-top: 0.5rem;
    }
</style>

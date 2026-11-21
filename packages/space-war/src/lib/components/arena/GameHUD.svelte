<script lang="ts">
    import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';
    import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import {
        formatCountdownText,
        formatMatchTimeRemaining,
        energyShiftNotice,
        formatRespawnCountdown,
        respawnProgressPercent
    } from '#lib/client/gameSession/spaceWarSession.js';
    import { RematchActions } from 'shared-ui';
    import { sortPlayersByScore, TIEBREAK_RULE } from '#lib/game/ui/leaderboard.js';

    interface Props {
        gameState: SpaceWarState;
        localSlotIndex: number | null;
        countdownText?: string;
        showResultOverlay?: boolean;
        rematchBusy?: boolean;
        rematchError?: string | null;
        hasRematch?: boolean;
        onRematch?: () => void;
        onJoinRematch?: () => void;
        onHome?: () => void;
    }

    let {
        gameState,
        localSlotIndex,
        countdownText = '',
        showResultOverlay = $bindable(false),
        rematchBusy = false,
        rematchError = null,
        hasRematch = false,
        onRematch,
        onJoinRematch,
        onHome
    }: Props = $props();

    const myShip = $derived(localSlotIndex !== null ? gameState.ships[localSlotIndex] : null);

    const matchTime = $derived(formatMatchTimeRemaining(gameState.matchTicksRemaining));
    const countdown = $derived(
        countdownText || formatCountdownText(gameState.phase, gameState.countdownTicksRemaining)
    );

    const respawnTicks = $derived(myShip?.respawnTicksRemaining ?? 0);
    const isRespawning = $derived(respawnTicks > 0);
    const respawnProgress = $derived(
        isRespawning ? respawnProgressPercent(respawnTicks, gameState.gameplaySettings.respawnDelaySec) : 0
    );
    const respawnText = $derived(isRespawning ? formatRespawnCountdown(respawnTicks) : null);

    const lowEnergy = $derived(myShip && myShip.weaponEnergy < SPACE_WAR_CONSTANTS.LOW_ENERGY_WARNING_THRESHOLD);
    const shiftNotice = $derived(myShip ? energyShiftNotice(myShip) : null);
    const lowShield = $derived(myShip && myShip.shieldEnergy < SPACE_WAR_CONSTANTS.LOW_SHIELD_WARNING_THRESHOLD);

    const winner = $derived(
        gameState.winnerId !== undefined ? gameState.players.find(p => p.slotIndex === gameState.winnerId) : null
    );

    const standings = $derived(sortPlayersByScore(gameState.players));

    function dismiss() {
        showResultOverlay = false;
    }

    function reopenResults() {
        showResultOverlay = true;
    }
</script>

<div class="hud-layer" data-testid="game-hud">
    <div class="hud-panel">
        {#if gameState.phase === 'countdown'}
            <div class="countdown" data-testid="countdown">{countdown}</div>
        {/if}

        <div class="hud-row">
            <span class="label">Time</span>
            <span class="value" data-testid="match-time">{matchTime}</span>
        </div>

        <ol class="scoreboard" data-testid="hud-scoreboard" aria-label="Scoreboard">
            {#each standings as player (player.slotIndex)}
                <li class="score-row" class:me={player.slotIndex === localSlotIndex}>
                    <span class="dot" style="background: {player.color}"></span>
                    <span class="score-name" title={player.name}>{player.name}</span>
                    <span class="score-kd" data-testid="hud-player-kd">{player.kills} / {player.deaths}</span>
                </li>
            {/each}
        </ol>

        {#if myShip && myShip.alive && myShip.respawnTicksRemaining <= 0}
            <div class="bars" title="Z / C move max capacity between Energy and Shield">
                <div class="bar-row" class:warning={lowEnergy}>
                    <span>Energy</span>
                    <div class="bar">
                        <div
                            class="fill energy"
                            style="width: {(myShip.weaponEnergy / myShip.weaponCapacity) * 100}%"
                        ></div>
                    </div>
                    <span>{Math.round(myShip.weaponEnergy)}/{Math.round(myShip.weaponCapacity)}</span>
                </div>
                <div class="bar-row" class:warning={lowShield}>
                    <span>Shield</span>
                    <div class="bar">
                        <div
                            class="fill shield"
                            style="width: {(myShip.shieldEnergy / myShip.shieldCapacity) * 100}%"
                        ></div>
                    </div>
                    <span>{Math.round(myShip.shieldEnergy)}/{Math.round(myShip.shieldCapacity)}</span>
                </div>
                {#if shiftNotice}
                    <div class="shift-notice" role="status" data-testid="energy-shift-notice">{shiftNotice}</div>
                {/if}
            </div>
        {/if}

        {#if gameState.phase === 'finished' && !showResultOverlay}
            <div class="winner" data-testid="winner-banner">
                {#if gameState.endReason === 'idle_timeout'}
                    Game ended — players were idle
                {:else if winner}
                    {winner.name} wins!
                {:else}
                    Draw!
                {/if}
            </div>
            <button type="button" class="results-btn" data-testid="show-results" onclick={reopenResults}>
                Show results
            </button>
        {/if}
    </div>

    {#if gameState.phase === 'finished' && showResultOverlay}
        <div class="result-overlay" role="presentation">
            <div
                class="result-card"
                role="dialog"
                aria-label="Game result"
                data-testid="result-overlay"
                onclick={e => e.stopPropagation()}
                onkeydown={e => e.stopPropagation()}
            >
                {#if gameState.endReason === 'idle_timeout'}
                    <h2 data-testid="winner-banner">Game ended — players were idle</h2>
                {:else if winner}
                    <h2 data-testid="winner-banner">{winner.name} wins!</h2>
                {:else}
                    <h2 data-testid="winner-banner">Draw!</h2>
                {/if}

                <table class="standings" data-testid="final-standings">
                    <thead>
                        <tr>
                            <th scope="col">#</th>
                            <th scope="col">Player</th>
                            <th scope="col">Kills</th>
                            <th scope="col">Deaths</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each standings as player, index (player.slotIndex)}
                            <tr
                                class:me={player.slotIndex === localSlotIndex}
                                class:top={player.slotIndex === gameState.winnerId}
                            >
                                <td>{index + 1}</td>
                                <td class="standings-name">
                                    <span class="dot" style="background: {player.color}"></span>
                                    <span title={player.name}>{player.name}</span>
                                </td>
                                <td>{player.kills}</td>
                                <td>{player.deaths}</td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
                <p class="tiebreak" data-testid="tiebreak-rule">{TIEBREAK_RULE}</p>

                <div class="actions">
                    <RematchActions {hasRematch} {rematchBusy} {rematchError} {onRematch} {onJoinRematch} />
                    {#if onHome}
                        <button type="button" class="secondary-btn" data-testid="result-home" onclick={onHome}>
                            Home
                        </button>
                    {/if}
                    <button type="button" class="secondary-btn" data-testid="result-dismiss" onclick={dismiss}>
                        Close
                    </button>
                </div>
            </div>
        </div>
    {/if}

    {#if isRespawning}
        <div class="respawn-overlay" data-testid="respawn-countdown" aria-live="polite">
            <div class="respawn-label">Respawning</div>
            <div
                class="respawn-track"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(respawnProgress)}
                aria-label="Respawn progress"
            >
                <div class="respawn-fill" style="width: {respawnProgress}%"></div>
            </div>
            <div class="respawn-meta">{Math.round(respawnProgress)}% · {respawnText}</div>
        </div>
    {/if}
</div>

<style>
    .hud-layer {
        position: absolute;
        inset: 0;
        z-index: 2;
        pointer-events: none;
    }
    .hud-panel {
        position: absolute;
        top: 0.75rem;
        right: 0.75rem;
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
    .label {
        color: var(--text-secondary);
    }
    .value {
        color: var(--game-accent);
        font-variant-numeric: tabular-nums;
    }
    .bars {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }
    .bar-row {
        display: grid;
        grid-template-columns: 3.5rem 1fr 3rem;
        align-items: center;
        gap: 0.35rem;
        font-size: 0.75rem;
    }
    .bar-row.warning {
        color: #f87171;
    }
    .bar {
        height: 6px;
        background: rgba(255, 255, 255, 0.1);
        border-radius: 3px;
        overflow: hidden;
    }
    .fill {
        height: 100%;
        transition: width 0.1s;
    }
    .fill.energy {
        background: #60a5fa;
    }
    .fill.shield {
        background: #34d399;
    }
    .shift-notice {
        font-size: 0.7rem;
        color: var(--game-accent);
    }
    .scoreboard {
        list-style: none;
        margin: 0;
        padding: 0.35rem 0 0;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        display: flex;
        flex-direction: column;
        gap: 0.15rem;
        font-size: 0.75rem;
    }
    .score-row {
        display: grid;
        grid-template-columns: 0.6rem minmax(0, 8rem) auto;
        align-items: center;
        gap: 0.4rem;
        color: var(--text-secondary);
    }
    .score-row.me {
        color: var(--text-primary);
        font-weight: 700;
    }
    .dot {
        width: 0.6rem;
        height: 0.6rem;
        border-radius: 50%;
        display: inline-block;
        flex-shrink: 0;
    }
    .score-name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .score-kd {
        font-variant-numeric: tabular-nums;
        text-align: right;
        justify-self: end;
    }
    .winner {
        text-align: center;
        font-weight: 700;
        font-size: 1.1rem;
        color: var(--game-accent);
        margin-top: 0.5rem;
    }
    .results-btn {
        pointer-events: auto;
        background: var(--game-accent);
        color: #0f172a;
        border: none;
        border-radius: 0.5rem;
        padding: 0.4rem 0.75rem;
        font-weight: 700;
        cursor: pointer;
    }
    .results-btn:focus-visible {
        outline: 2px solid var(--game-accent-soft);
        outline-offset: 2px;
    }
    .standings {
        width: 100%;
        border-collapse: collapse;
        margin: 0 0 0.75rem;
        font-size: 0.9rem;
        font-variant-numeric: tabular-nums;
    }
    .standings th {
        color: var(--text-secondary);
        font-weight: 600;
        font-size: 0.75rem;
        padding: 0.25rem 0.4rem;
        border-bottom: 1px solid #334155;
    }
    .standings td {
        padding: 0.3rem 0.4rem;
        color: #cbd5e1;
    }
    .standings tr.me td {
        font-weight: 700;
        color: #f1f5f9;
    }
    .standings tr.top td {
        color: var(--game-accent);
    }
    .standings-name {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        text-align: left;
        max-width: 10rem;
    }
    .standings-name span:last-child {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .tiebreak {
        margin: 0 0 1rem;
        font-size: 0.75rem;
        color: var(--text-secondary);
    }
    .result-overlay {
        position: fixed;
        inset: 0;
        z-index: 50;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0, 0, 0, 0.6);
        pointer-events: auto;
        animation: result-fade-in 0.25s ease;
    }
    .result-card {
        background: #1e293b;
        border: 2px solid var(--game-accent);
        border-radius: 12px;
        padding: 1.5rem 2rem;
        text-align: center;
        box-shadow: 0 0 40px var(--game-accent-glow);
        animation: result-pop-in 0.35s ease;
        width: min(26rem, calc(100vw - 2rem));
        max-height: calc(100dvh - 2rem);
        overflow-y: auto;
        box-sizing: border-box;
    }
    .result-card h2 {
        color: var(--game-accent);
        font-size: 1.75rem;
        margin: 0 0 1rem;
    }
    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        justify-content: center;
        align-items: center;
    }
    .secondary-btn {
        background: transparent;
        border: 1px solid #64748b;
        color: #e2e8f0;
        border-radius: 0.5rem;
        padding: 0.5rem 1rem;
        font-weight: 600;
        cursor: pointer;
        pointer-events: auto;
    }
    .secondary-btn:hover {
        border-color: #94a3b8;
    }
    @keyframes result-fade-in {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }
    @keyframes result-pop-in {
        from {
            opacity: 0;
            transform: scale(0.92);
        }
        to {
            opacity: 1;
            transform: scale(1);
        }
    }
    .respawn-overlay {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.65rem;
        width: min(20rem, calc(100% - 2rem));
        padding: 1.1rem 1.35rem;
        background: rgba(15, 23, 42, 0.88);
        border: 1px solid color-mix(in srgb, var(--game-accent) 45%, transparent);
        border-radius: 10px;
        box-shadow: 0 0 24px color-mix(in srgb, var(--game-accent-glow) 55%, transparent);
    }
    .respawn-label {
        font-size: 1.05rem;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--game-accent-soft);
    }
    .respawn-track {
        width: 100%;
        height: 12px;
        background: rgba(255, 255, 255, 0.1);
        border-radius: 6px;
        overflow: hidden;
    }
    .respawn-fill {
        height: 100%;
        background: linear-gradient(90deg, var(--game-accent-strong), var(--game-accent-soft));
        box-shadow: 0 0 10px var(--game-accent-glow);
        transition: width 0.08s linear;
    }
    .respawn-meta {
        font-size: 0.8rem;
        font-variant-numeric: tabular-nums;
        color: var(--text-secondary);
    }
</style>

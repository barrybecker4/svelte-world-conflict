<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import type { BattleAnimationState } from '#lib/client/stores/battleAnimationStore.js';
    import type { Planet } from '#lib/game/entities/gameTypes.js';
    import { removeBattleAnimation } from '#lib/client/stores/battleAnimationStore.js';
    import { DiceDisplay } from 'shared-ui';
    import ShipCountDisplay from './ShipCountDisplay.svelte';

    export let animationState: BattleAnimationState;
    export let planet: Planet;
    /** Position from layout; parent always provides this when overlay is rendered */
    export let position: { x: number; y: number; below: boolean };

    function handleClose() {
        removeBattleAnimation(animationState.replay.id);
    }

    // Get info from replay
    $: replay = animationState.replay;
    $: attackerColor = replay.attackerColor;
    $: defenderColor = replay.defenderColor;
    $: attackerName = replay.attackerName;
    $: defenderName = replay.defenderName;

    // Dice display
    $: attackerDice = animationState.currentDiceRolls?.attacker ?? [];
    $: defenderDice = animationState.currentDiceRolls?.defender ?? [];

    const overlayWidth = 200;
    const overlayHeight = 88;

    // Keep animations updating
    let animationFrame: number;
    let tick = 0;

    function updateTick() {
        tick++;
        animationFrame = requestAnimationFrame(updateTick);
    }

    onMount(() => {
        updateTick();
    });

    onDestroy(() => {
        if (animationFrame) {
            cancelAnimationFrame(animationFrame);
        }
    });

    // Determine outcome colors
    $: outcomeIsAttackerWin = replay.winnerId === replay.attackerPlayerId;

    // Casualties from last round result
    $: attackerCasualties = animationState.lastRoundResult?.attackerLost;
    $: defenderCasualties = animationState.lastRoundResult?.defenderLost;
</script>

<!-- Battle Animation Overlay -->
<g class="battle-overlay" transform="translate({position.x}, {position.y})">
    <!-- Background panel -->
    <rect
        x="0"
        y="0"
        width={overlayWidth}
        height={overlayHeight}
        rx="8"
        fill="rgba(5, 5, 15, 0.5)"
        stroke="#ef4444ee"
        stroke-width="1"
        class="panel-bg"
    />

    <!-- Battle header -->
    <text
        x={overlayWidth / 2}
        y="16"
        text-anchor="middle"
        fill="#ef4444"
        font-size="10"
        font-weight="bold"
        class="battle-title"
    >
        Battle at {replay.planetName}
    </text>

    <!-- Close button -->
    <g
        class="close-button"
        role="button"
        tabindex="0"
        on:click={handleClose}
        on:keydown={e => e.key === 'Enter' && handleClose()}
    >
        <circle cx={overlayWidth - 12} cy="12" r="8" fill="rgba(0, 0, 0, 0.5)" stroke="#ef4444" stroke-width="1" />
        <line x1={overlayWidth - 16} y1="8" x2={overlayWidth - 8} y2="16" stroke="#ef4444" stroke-width="1.5" />
        <line x1={overlayWidth - 8} y1="8" x2={overlayWidth - 16} y2="16" stroke="#ef4444" stroke-width="1.5" />
    </g>

    <!-- Attacker side (left): name, ship count, then dice/outcome in same band -->
    <g transform="translate(10, 24)">
        <text x="45" y="10" text-anchor="middle" fill={attackerColor} font-size="9" font-weight="bold">
            {attackerName}
        </text>

        <!-- Ship count and casualties -->
        <ShipCountDisplay shipCount={animationState.displayedAttackerShips} casualties={attackerCasualties} />

        <!-- Dice (same vertical band as outcome toast - only one shown at a time) -->
        <g transform="translate(0, 20) scale(0.8)">
            <DiceDisplay dice={attackerDice} color={attackerColor} offsetX={5} innerOffset={15} />
        </g>
    </g>

    <!-- VS divider -->
    <line
        x1={overlayWidth / 2}
        y1="30"
        x2={overlayWidth / 2}
        y2="72"
        stroke="#374151"
        stroke-width="1.5"
        stroke-dasharray="5 2"
    />
    <text x={overlayWidth / 2} y="50" text-anchor="middle" fill="#6b7280" font-size="10" font-weight="bold">VS</text>

    <!-- Defender side (right) -->
    <g transform="translate({overlayWidth / 2 + 10}, 24)">
        <text x="45" y="10" text-anchor="middle" fill={defenderColor} font-size="9" font-weight="bold">
            {defenderName}
        </text>

        <!-- Ship count and casualties -->
        <ShipCountDisplay shipCount={animationState.displayedDefenderShips} casualties={defenderCasualties} />

        <!-- Dice (same band as outcome) -->
        <g transform="translate(0, 20) scale(0.8)">
            <DiceDisplay dice={defenderDice} color={defenderColor} offsetX={20} innerOffset={0} />
        </g>
    </g>

    <!-- Outcome message (reuses same band as dice - only one visible at a time) -->
    {#if animationState.outcomeMessage}
        <g class="outcome-message">
            <rect
                x="10"
                y={overlayHeight - 20}
                width={overlayWidth - 20}
                height="14"
                rx="4"
                fill={outcomeIsAttackerWin ? attackerColor : defenderColor}
                opacity="0.7"
            />
            <text
                x={overlayWidth / 2}
                y={overlayHeight - 9}
                text-anchor="middle"
                fill="white"
                font-size="9"
                font-weight="bold"
            >
                {animationState.outcomeMessage}
            </text>
        </g>
    {/if}
</g>

<!-- Connecting line from overlay to planet (decorative; must not block planet drops) -->
<line
    x1={planet.position.x}
    y1={position.below ? position.y : position.y + overlayHeight}
    x2={planet.position.x}
    y2={position.below ? planet.position.y + 22 : planet.position.y - 16}
    stroke="#ef4444"
    stroke-width="2"
    stroke-dasharray="6 3"
    opacity="0.7"
    pointer-events="none"
    class="battle-connector"
/>

<!-- Battle indicator on planet (decorative; must not block planet drops) -->
<g transform="translate({planet.position.x}, {planet.position.y})" pointer-events="none" class="battle-planet-ring">
    <circle r="28" fill="none" stroke="#ef4444" stroke-width="2" class="battle-ring" pointer-events="none" />
</g>

<style>
    .battle-overlay {
        pointer-events: all;
    }

    .battle-connector,
    .battle-planet-ring {
        pointer-events: none;
    }

    .close-button {
        cursor: pointer;
    }

    .close-button:hover circle {
        fill: rgba(0, 0, 0, 0.7);
    }

    .panel-bg {
        animation: pulse-border 1.8s ease-in-out infinite;
    }

    .battle-title {
        animation: flash-title 2s ease-in-out infinite alternate;
    }

    .outcome-message {
        animation: slide-up 0.5s ease-out;
    }

    .battle-ring {
        animation: battle-pulse 0.4s ease-in-out infinite;
    }

    @keyframes pulse-border {
        0%,
        100% {
            stroke-opacity: 1;
        }
        50% {
            stroke-opacity: 0.4;
        }
    }

    @keyframes flash-title {
        0% {
            fill: #ef4444;
        }
        100% {
            fill: #fca5a5;
        }
    }

    @keyframes slide-up {
        0% {
            transform: translateY(15px);
            opacity: 0;
        }
        100% {
            transform: translateY(0);
            opacity: 1;
        }
    }

    @keyframes battle-pulse {
        0%,
        100% {
            stroke-opacity: 1;
            r: 28;
        }
        50% {
            stroke-opacity: 0.3;
            r: 32;
        }
    }
</style>

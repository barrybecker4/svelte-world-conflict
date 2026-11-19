<script lang="ts">
    import type { TokenType } from '#lib/game/entities/gameTypes.js';
    import { getPlayerColor } from '#lib/game/constants/playerConfigs.js';
    import { playerColorGlow } from '#lib/utils/playerBadgeUtils.js';
    import TokenIcon from './TokenIcon.svelte';

    interface Props {
        token: TokenType;
        slotIndex: number;
        /**
         * piece — board pawn (large)
         * owner — property-header ownership mark (small, left)
         * list — player list row
         */
        size?: 'piece' | 'owner' | 'list';
        title?: string;
    }

    let { token, slotIndex, size = 'piece', title }: Props = $props();

    const color = $derived(getPlayerColor(slotIndex));
    const glow = $derived(size === 'owner' ? 'transparent' : playerColorGlow(color, 0.75));
    const iconSize = $derived(size === 'piece' ? '55%' : size === 'owner' ? '65%' : '13px');
</script>

<div
    class="player-badge"
    class:piece={size === 'piece'}
    class:owner={size === 'owner'}
    class:list={size === 'list'}
    style="--badge-color: {color}; --badge-glow: {glow}"
    {title}
>
    <TokenIcon {token} {slotIndex} size={iconSize} fill="white" />
</div>

<style>
    .player-badge {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        border-radius: 50%;
        background: var(--badge-color);
        border: 2px solid #ffffff;
        box-shadow: 0 0 9px 2px var(--badge-glow);
        box-sizing: border-box;
        color: #ffffff;
    }

    .player-badge.piece {
        width: clamp(1.15em, min(2.8vw, 2.8vh), 3.4em);
        height: clamp(1.15em, min(2.8vw, 2.8vh), 3.4em);
    }

    .player-badge.owner {
        width: clamp(0.55em, min(1.35vw, 1.35vh), 1.05em);
        height: clamp(0.55em, min(1.35vw, 1.35vh), 1.05em);
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.45);
        box-shadow: none;
    }

    .player-badge.list {
        width: 26px;
        height: 26px;
    }

    .player-badge :global(.token-icon) {
        filter: none;
    }

    .player-badge :global(.token-svg) {
        filter: none;
    }
</style>

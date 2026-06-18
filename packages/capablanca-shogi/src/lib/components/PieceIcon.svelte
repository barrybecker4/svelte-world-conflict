<script lang="ts">
    import type { PieceType, Player } from '$lib/game/types';

    interface Props {
        type: PieceType;
        player: Player;
        size?: number;
    }

    let { type, player, size = 40 }: Props = $props();

    const WHITE_SYMBOLS: Partial<Record<PieceType, string>> = {
        king: '♔', queen: '♕', rook: '♖', bishop: '♗', knight: '♘', pawn: '♙'
    };
    const BLACK_SYMBOLS: Partial<Record<PieceType, string>> = {
        king: '♚', queen: '♛', rook: '♜', bishop: '♝', knight: '♞', pawn: '♟'
    };

    const isComposite = $derived(type === 'archbishop' || type === 'chancellor');
    const symbol = $derived(player === 0 ? WHITE_SYMBOLS[type] : BLACK_SYMBOLS[type]);
    const baseType = $derived<'bishop' | 'rook'>(type === 'archbishop' ? 'bishop' : 'rook');
    const baseSymbol = $derived(player === 0 ? WHITE_SYMBOLS[baseType] : BLACK_SYMBOLS[baseType]);
    const knightSymbol = $derived(player === 0 ? '♘' : '♞');

    const fontSize = $derived(size * 0.55);
    const smallSize = $derived(size * 0.32);
</script>

{#if isComposite}
    <span class="composite" style="font-size: {fontSize}px; width: {size}px; height: {size}px;">
        <span class="base">{baseSymbol}</span>
        <span class="overlay" style="font-size: {smallSize}px;">{knightSymbol}</span>
    </span>
{:else if symbol}
    <span class="piece" style="font-size: {fontSize}px; line-height: {size}px;">{symbol}</span>
{/if}

<style>
    .piece {
        display: inline-block;
        text-align: center;
        user-select: none;
        line-height: 1;
        filter: drop-shadow(0 1px 1px rgba(0,0,0,0.5));
    }

    .composite {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        user-select: none;
    }

    .base {
        filter: drop-shadow(0 1px 1px rgba(0,0,0,0.5));
        line-height: 1;
    }

    .overlay {
        position: absolute;
        bottom: 1px;
        right: 1px;
        line-height: 1;
        opacity: 0.85;
        filter: drop-shadow(0 0 1px rgba(0,0,0,0.8));
    }
</style>

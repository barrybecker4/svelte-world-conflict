<script lang="ts">
    import type { PieceType, Player } from '#lib/game/types.js';

    interface Props {
        type: PieceType;
        player: Player;
        size?: number;
    }

    let { type, player, size = 40 }: Props = $props();

    // Both players use the solid (filled) glyph variants so color is fully controlled by CSS.
    // \uFE0E (text variation selector) forces text rendering instead of emoji on iOS,
    // which would otherwise ignore CSS color for characters like ♟ (U+265F).
    const VS15 = '\uFE0E';
    const WHITE_SYMBOLS: Partial<Record<PieceType, string>> = {
        king: `♚${VS15}`,
        queen: `♛${VS15}`,
        rook: `♜${VS15}`,
        bishop: `♝${VS15}`,
        knight: `♞${VS15}`,
        pawn: `♟${VS15}`
    };
    const BLACK_SYMBOLS: Partial<Record<PieceType, string>> = {
        king: `♚${VS15}`,
        queen: `♛${VS15}`,
        rook: `♜${VS15}`,
        bishop: `♝${VS15}`,
        knight: `♞${VS15}`,
        pawn: `♟${VS15}`
    };

    const isComposite = $derived(type === 'archbishop' || type === 'chancellor');
    const symbol = $derived(player === 0 ? WHITE_SYMBOLS[type] : BLACK_SYMBOLS[type]);
    const baseType = $derived<'bishop' | 'rook'>(type === 'archbishop' ? 'bishop' : 'rook');
    const baseSymbol = $derived(player === 0 ? WHITE_SYMBOLS[baseType] : BLACK_SYMBOLS[baseType]);
    const knightSymbol = $derived(player === 0 ? `♘${VS15}` : `♞${VS15}`);

    const fontSize = $derived(size * 0.7);
    const smallSize = $derived(size * 0.38);

    // White pieces: warm cream with heavy dark outline shadow so they pop on light squares too.
    // Black pieces: near-black charcoal with a soft white halo so they read on dark squares.
    const pieceColor = $derived(player === 0 ? '#f0e6cc' : '#1e1b18');
    const pieceFilter = $derived(
        player === 0
            ? 'drop-shadow(0 0 2.5px #000) drop-shadow(0 0 1.5px #000) drop-shadow(0 3px 5px rgba(0,0,0,0.7))'
            : 'drop-shadow(0 0 2px rgba(255,255,255,0.55)) drop-shadow(0 0 1px rgba(255,255,255,0.35)) drop-shadow(0 3px 5px rgba(0,0,0,0.5))'
    );
</script>

{#if isComposite}
    <span class="composite" style="font-size: {fontSize}px; width: {size}px; height: {size}px; color: {pieceColor};">
        <span class="base" style="filter: {pieceFilter};">{baseSymbol}</span>
        <span class="overlay" style="font-size: {smallSize}px; filter: {pieceFilter};">{knightSymbol}</span>
    </span>
{:else if symbol}
    <span
        class="piece"
        style="font-size: {fontSize}px; line-height: {size}px; color: {pieceColor}; filter: {pieceFilter};"
        >{symbol}</span
    >
{/if}

<style>
    .piece {
        display: inline-block;
        text-align: center;
        user-select: none;
        line-height: 1;
    }

    .composite {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        user-select: none;
    }

    .base {
        line-height: 1;
    }

    .overlay {
        position: absolute;
        bottom: 1px;
        right: 1px;
        line-height: 1;
        opacity: 0.9;
    }
</style>

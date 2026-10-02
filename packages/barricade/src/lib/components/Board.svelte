<script lang="ts">
    import type { BarricadeState, Cell, Wall } from '$lib/game/types';
    import { HOMES, legalPawnDestinations, legalWalls, sameCell } from '$lib/game/rules';

    interface Props {
        position: BarricadeState;
        interactive: boolean;
        onPawn: (from: Cell, to: Cell) => void;
        onWall: (wall: Wall) => void;
    }

    let { position, interactive, onPawn, onWall }: Props = $props();

    const cell = 44;
    const gap = 2;
    const step = cell + gap;
    const pad = 8;
    const wallHit = 18;

    let selected = $state<0 | 1 | null>(null);
    let layoutKey = '';

    $effect(() => {
        const pawns = position.pawns
            .flat()
            .map(pawn => `${pawn.r},${pawn.c}`)
            .join('|');
        const key = `${position.phase}:${position.currentPlayer}:${position.winner}:${position.walls.length}:${pawns}`;
        if (layoutKey === key) return;
        layoutKey = key;
        selected = null;
    });

    const seat = $derived(position.currentPlayer);
    const from = $derived(selected === null ? null : position.pawns[seat][selected]);
    const dests = $derived(
        from && position.phase === 'pawn' && interactive ? legalPawnDestinations(position, from) : []
    );
    const walls = $derived(position.phase === 'wall' && interactive ? legalWalls(position) : []);

    function pawnAt(r: number, c: number): { seat: 0 | 1; index: 0 | 1 } | null {
        for (const owner of [0, 1] as const) {
            for (const index of [0, 1] as const) {
                const pawn = position.pawns[owner][index];
                if (pawn.r === r && pawn.c === c) return { seat: owner, index };
            }
        }
        return null;
    }

    function isDest(r: number, c: number): boolean {
        return dests.some(cellPos => cellPos.r === r && cellPos.c === c);
    }

    function homeOwner(r: number, c: number): 0 | 1 | null {
        if (HOMES[0].some(h => h.r === r && h.c === c)) return 0;
        if (HOMES[1].some(h => h.r === r && h.c === c)) return 1;
        return null;
    }

    function clickCell(r: number, c: number) {
        if (!interactive || position.phase !== 'pawn' || position.winner !== null) return;
        const pawn = pawnAt(r, c);
        if (pawn && pawn.seat === seat) {
            selected = pawn.index;
            return;
        }
        if (!from || !isDest(r, c)) return;
        onPawn(from, { r, c });
    }

    function wallStyle(wall: Wall): string {
        if (wall.orientation === 'horizontal') {
            const left = pad + wall.c * step;
            const top = pad + wall.r * step + cell + gap / 2 - wallHit / 2;
            return `left:${left}px;top:${top}px;width:${cell * 2 + gap}px;height:${wallHit}px;`;
        }
        const left = pad + wall.c * step + cell + gap / 2 - wallHit / 2;
        const top = pad + wall.r * step;
        return `left:${left}px;top:${top}px;width:${wallHit}px;height:${cell * 2 + gap}px;`;
    }

    const rows = Array.from({ length: 14 }, (_, r) => r);
    const cols = Array.from({ length: 11 }, (_, c) => c);
</script>

<div
    class="board"
    style:width="{pad * 2 + 11 * step - gap}px"
    style:height="{pad * 2 + 14 * step - gap}px"
    data-testid="board"
>
    {#each rows as r (r)}
        {#each cols as c (c)}
            {@const pawn = pawnAt(r, c)}
            {@const home = homeOwner(r, c)}
            <button
                type="button"
                class="cell"
                class:dest={isDest(r, c)}
                class:home-amber={home === 0}
                class:home-cyan={home === 1}
                class:selected={from ? sameCell(from, { r, c }) : false}
                data-testid="cell-{r}-{c}"
                style:left="{pad + c * step}px"
                style:top="{pad + r * step}px"
                style:width="{cell}px"
                style:height="{cell}px"
                aria-label={pawn ? `Pawn of seat ${pawn.seat + 1}` : `Square ${r + 1}, ${c + 1}`}
                onclick={() => clickCell(r, c)}
            >
                {#if pawn}
                    <span
                        class="pawn"
                        class:amber={pawn.seat === 0}
                        class:cyan={pawn.seat === 1}
                        data-testid="pawn-{pawn.seat}-{pawn.index}"
                    ></span>
                {/if}
            </button>
        {/each}
    {/each}

    {#each position.walls as wall (`${wall.orientation}-${wall.r}-${wall.c}`)}
        <div
            class="wall placed"
            class:horizontal={wall.orientation === 'horizontal'}
            style={wallStyle(wall)}
            aria-hidden="true"
        ></div>
    {/each}

    {#each walls as wall (`hit-${wall.orientation}-${wall.r}-${wall.c}`)}
        <button
            type="button"
            class="wall hit"
            class:horizontal={wall.orientation === 'horizontal'}
            style={wallStyle(wall)}
            data-testid={wall.orientation === 'vertical' ? `wall-v-${wall.r}-${wall.c}` : `wall-h-${wall.r}-${wall.c}`}
            aria-label={wall.orientation === 'vertical'
                ? `Vertical wall at row ${wall.r + 1}, column ${wall.c + 1}`
                : `Horizontal wall at row ${wall.r + 1}, column ${wall.c + 1}`}
            onclick={() => onWall(wall)}
        ></button>
    {/each}
</div>

<style>
    .board {
        position: relative;
        background: #0f172a;
        border-radius: 0.75rem;
        border: 1px solid #334155;
    }
    .cell {
        position: absolute;
        padding: 0;
        border: 1px solid #1e293b;
        border-radius: 0.35rem;
        background: #1e293b;
        display: grid;
        place-items: center;
    }
    .cell.home-amber {
        background: rgba(245, 158, 11, 0.16);
    }
    .cell.home-cyan {
        background: rgba(34, 211, 238, 0.16);
    }
    .cell.dest {
        background: rgba(245, 158, 11, 0.38);
        border-color: var(--game-accent);
    }
    .cell.selected {
        outline: 2px solid var(--game-accent);
        outline-offset: -2px;
    }
    .cell:focus-visible,
    .wall.hit:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: 2px;
        z-index: 3;
    }
    .pawn {
        width: 22px;
        height: 22px;
        border-radius: 999px;
        box-shadow: inset 0 0 0 2px rgba(15, 23, 42, 0.45);
        pointer-events: none;
    }
    .pawn.amber {
        background: #f59e0b;
    }
    .pawn.cyan {
        background: #22d3ee;
    }
    .wall {
        position: absolute;
        z-index: 2;
        border-radius: 999px;
    }
    .wall.placed {
        background: #e2e8f0;
        pointer-events: none;
    }
    .wall.placed.horizontal {
        height: 8px !important;
        margin-top: 5px;
    }
    .wall.placed:not(.horizontal) {
        width: 8px !important;
        margin-left: 5px;
    }
    .wall.hit {
        padding: 0;
        border: 0;
        background: rgba(226, 232, 240, 0.28);
        min-width: 18px;
        min-height: 18px;
    }
    .wall.hit:hover {
        background: rgba(245, 158, 11, 0.7);
    }
</style>

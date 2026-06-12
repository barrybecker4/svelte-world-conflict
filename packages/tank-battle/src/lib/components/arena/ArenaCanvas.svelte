<script lang="ts">
    import type { TankBattleState } from '$lib/game/entities/gameTypes';
    import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { getPlayerGlow } from '$lib/game/constants/playerConfigs';
    import { drawTank } from '$lib/game/rendering/drawTank';
    import { healthBarColor } from '$lib/game/rendering/healthBarColor';

    interface Props {
        gameState: TankBattleState;
        countdownText?: string;
    }

    let { gameState, countdownText = '' }: Props = $props();

    let canvasEl: HTMLCanvasElement | undefined = $state();
    let frameId: number | null = null;

    $effect(() => {
        if (!canvasEl) return;

        const canvas = canvasEl;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const context = ctx;

        function draw() {
            const w = gameState.arenaWidth;
            const h = gameState.arenaHeight;
            canvas.width = w;
            canvas.height = h;

            context.fillStyle = '#0a0f1a';
            context.fillRect(0, 0, w, h);

            drawGrid(context, w, h);

            for (const wall of gameState.walls) {
                if (wall.destroyed) continue;
                const alpha = 0.4 + (wall.health / wall.maxHealth) * 0.6;
                context.fillStyle = `rgba(100, 116, 139, ${alpha})`;
                context.strokeStyle = `rgba(148, 163, 184, ${alpha})`;
                context.lineWidth = 1;
                context.fillRect(wall.x, wall.y, wall.width, wall.height);
                context.strokeRect(wall.x + 0.5, wall.y + 0.5, wall.width - 1, wall.height - 1);
            }

            context.strokeStyle = 'rgba(34, 211, 238, 0.8)';
            context.lineWidth = 3;
            context.shadowColor = 'rgba(34, 211, 238, 0.5)';
            context.shadowBlur = 8;
            context.strokeRect(2, 2, w - 4, h - 4);
            context.shadowBlur = 0;

            for (const bullet of gameState.bullets) {
                context.beginPath();
                context.arc(bullet.x, bullet.y, TANK_BATTLE_CONSTANTS.BULLET_RADIUS, 0, Math.PI * 2);
                context.fillStyle = '#fef08a';
                context.shadowColor = '#facc15';
                context.shadowBlur = 10;
                context.fill();
                context.shadowBlur = 0;
            }

            for (const player of gameState.players) {
                const tank = gameState.tanks[player.slotIndex];
                if (!tank?.alive) continue;
                drawTank(context, tank.x, tank.y, tank.angle, player.color, getPlayerGlow(player.slotIndex));
                drawHealthBar(context, tank.x, tank.y - 20, tank.health, tank.maxHealth);
            }

            if (countdownText) {
                context.fillStyle = 'rgba(0, 0, 0, 0.5)';
                context.fillRect(0, 0, w, h);
                context.font = 'bold 72px system-ui';
                context.textAlign = 'center';
                context.textBaseline = 'middle';
                context.fillStyle = '#22d3ee';
                context.shadowColor = 'rgba(34, 211, 238, 0.8)';
                context.shadowBlur = 20;
                context.fillText(countdownText, w / 2, h / 2);
                context.shadowBlur = 0;
            }

            frameId = requestAnimationFrame(draw);
        }

        draw();

        return () => {
            if (frameId !== null) cancelAnimationFrame(frameId);
        };
    });

    function drawGrid(ctx: CanvasRenderingContext2D, w: number, h: number) {
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.06)';
        ctx.lineWidth = 1;
        const step = TANK_BATTLE_CONSTANTS.TILE_SIZE;
        for (let x = 0; x <= w; x += step) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
            ctx.stroke();
        }
        for (let y = 0; y <= h; y += step) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }
    }

    function drawHealthBar(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        health: number,
        maxHealth: number
    ) {
        const barW = 20;
        const barH = 2;
        const pct = health / maxHealth;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.fillRect(x - barW / 2, y, barW, barH);
        ctx.fillStyle = healthBarColor(pct);
        ctx.fillRect(x - barW / 2, y, barW * pct, barH);
    }
</script>

<div
    class="arena-wrapper"
    style="--arena-w: {gameState.arenaWidth}; --arena-h: {gameState.arenaHeight}"
>
    <canvas bind:this={canvasEl} class="arena-canvas" aria-label="Tank battle arena"></canvas>
</div>

<style>
    .arena-wrapper {
        --arena-chrome: 10rem;
        width: min(
            100%,
            calc((100dvh - var(--arena-chrome)) * var(--arena-w) / var(--arena-h))
        );
        aspect-ratio: var(--arena-w) / var(--arena-h);
        margin: 0 auto;
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        border: 2px solid rgba(34, 211, 238, 0.3);
        border-radius: 8px;
        box-shadow: 0 0 30px rgba(34, 211, 238, 0.1);
    }

    .arena-canvas {
        display: block;
        width: 100%;
        height: 100%;
    }
</style>

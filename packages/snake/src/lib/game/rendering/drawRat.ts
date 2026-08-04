/** Animated cartoon rat for food kind 'rat'. */
export function drawRat(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    thickness: number,
    timeMs: number,
    foodId: number
): void {
    const r = thickness / 2;
    const phase = foodId * 1.7;
    const t = timeMs / 1000;
    const breathe = 1 + Math.sin(t * 3.2 + phase) * 0.04;
    const bob = Math.sin(t * 2.4 + phase) * r * 0.08;
    const tailWag = Math.sin(t * 5.5 + phase) * 0.45;
    const noseSniff = Math.sin(t * 7 + phase) * r * 0.06;
    const earTwitch = Math.sin(t * 1.3 + phase) > 0.92 ? -0.25 : 0;
    const faceRight = foodId % 2 === 0 ? 1 : -1;

    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(faceRight * breathe, breathe);

    drawRatShadow(ctx, r);
    drawRatTail(ctx, r, tailWag);
    drawRatHindLeg(ctx, r);
    drawRatBody(ctx, r);
    drawRatBelly(ctx, r);
    drawRatFrontPaw(ctx, r);
    drawRatHead(ctx, r, earTwitch, noseSniff, t, phase);

    ctx.restore();
}

function drawRatShadow(ctx: CanvasRenderingContext2D, r: number): void {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.55, r * 0.95, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
}

function drawRatTail(ctx: CanvasRenderingContext2D, r: number, tailWag: number): void {
    ctx.strokeStyle = '#9a6b4f';
    ctx.lineWidth = Math.max(1.2, r * 0.22);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, r * 0.05);
    ctx.bezierCurveTo(
        -r * 1.35,
        r * 0.15 + Math.sin(tailWag) * r * 0.2,
        -r * 1.7,
        -r * 0.35 + Math.cos(tailWag) * r * 0.25,
        -r * 2.05,
        -r * 0.1 + Math.sin(tailWag * 1.4) * r * 0.35
    );
    ctx.stroke();
}

function drawRatHindLeg(ctx: CanvasRenderingContext2D, r: number): void {
    ctx.fillStyle = '#6b4f3a';
    ctx.beginPath();
    ctx.ellipse(-r * 0.45, r * 0.35, r * 0.28, r * 0.18, -0.2, 0, Math.PI * 2);
    ctx.fill();
}

function drawRatBody(ctx: CanvasRenderingContext2D, r: number): void {
    const bodyGrad = ctx.createRadialGradient(-r * 0.1, -r * 0.15, r * 0.1, 0, 0, r * 1.2);
    bodyGrad.addColorStop(0, '#b08968');
    bodyGrad.addColorStop(1, '#7a563c');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.95, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
}

function drawRatBelly(ctx: CanvasRenderingContext2D, r: number): void {
    ctx.fillStyle = '#d6b48a';
    ctx.beginPath();
    ctx.ellipse(r * 0.05, r * 0.18, r * 0.55, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
}

function drawRatFrontPaw(ctx: CanvasRenderingContext2D, r: number): void {
    ctx.fillStyle = '#6b4f3a';
    ctx.beginPath();
    ctx.ellipse(r * 0.45, r * 0.38, r * 0.2, r * 0.14, 0.15, 0, Math.PI * 2);
    ctx.fill();
}

function drawRatEar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rot: number,
    innerRx: number,
    innerRy: number,
    twitch = 0
): void {
    ctx.save();
    ctx.translate(cx, cy);
    if (twitch) ctx.rotate(twitch);
    ctx.fillStyle = '#8b6346';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8a0a0';
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.08, innerRx, innerRy, rot, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawRatWhiskers(
    ctx: CanvasRenderingContext2D,
    r: number,
    noseSniff: number,
    t: number,
    phase: number
): void {
    ctx.strokeStyle = 'rgba(245, 245, 244, 0.75)';
    ctx.lineWidth = Math.max(0.8, r * 0.06);
    const wBaseX = r * 1.05 + noseSniff;
    const wBaseY = r * 0.08;
    for (const [dx, dy] of [
        [r * 0.55, -r * 0.18],
        [r * 0.6, 0],
        [r * 0.55, r * 0.16],
        [-r * 0.2, -r * 0.12],
        [-r * 0.25, 0.02],
        [-r * 0.2, r * 0.12]
    ] as const) {
        ctx.beginPath();
        ctx.moveTo(wBaseX, wBaseY);
        ctx.lineTo(wBaseX + dx, wBaseY + dy + Math.sin(t * 6 + phase + dy) * r * 0.04);
        ctx.stroke();
    }
}

function drawRatHead(
    ctx: CanvasRenderingContext2D,
    r: number,
    earTwitch: number,
    noseSniff: number,
    t: number,
    phase: number
): void {
    ctx.fillStyle = '#8b6346';
    ctx.beginPath();
    ctx.ellipse(r * 0.7, -r * 0.05, r * 0.52, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    drawRatEar(ctx, r * 0.55, -r * 0.45, r * 0.22, r * 0.26, -0.35, r * 0.12, r * 0.14, earTwitch);
    drawRatEar(ctx, r * 0.85, -r * 0.4, r * 0.18, r * 0.22, 0.2, r * 0.1, r * 0.12);

    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.arc(r * 0.85, -r * 0.12, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fafaf9';
    ctx.beginPath();
    ctx.arc(r * 0.88, -r * 0.15, r * 0.035, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#c4a484';
    ctx.beginPath();
    ctx.ellipse(r * 1.05 + noseSniff, r * 0.05, r * 0.28, r * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.ellipse(r * 1.25 + noseSniff, r * 0.02, r * 0.1, r * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();

    drawRatWhiskers(ctx, r, noseSniff, t, phase);
}

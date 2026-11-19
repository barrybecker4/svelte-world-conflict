import { Texture } from 'pixi.js';
import type { ThemePalette } from '#lib/renderer/terrain/themes.js';
import { createFbmNoise, mulberry32 } from '#lib/renderer/terrain/noise.js';

const TILE = 256;

function hexToRgb(hex: number): [number, number, number] {
    return [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff];
}

function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Tileable noise-blended ground texture with speckle detail. */
export function generateGroundTexture(theme: ThemePalette, seed: number): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = TILE;
    canvas.height = TILE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('textures: 2D canvas context unavailable');
    const image = ctx.createImageData(TILE, TILE);

    const noise = createFbmNoise(seed, 4);
    const detail = createFbmNoise(seed + 7717, 5);
    const rand = mulberry32(seed + 31);
    const a = hexToRgb(theme.groundA);
    const b = hexToRgb(theme.groundB);
    const speckle = hexToRgb(theme.groundSpeckle);

    for (let y = 0; y < TILE; y++) {
        for (let x = 0; x < TILE; x++) {
            const u = x / TILE;
            const v = y / TILE;
            const n = noise(u, v);
            const d = detail(u * 3 % 1, v * 3 % 1);
            let rgb = mix(a, b, n);
            // Fine-grain shading from the detail octave (keep mild so sprites stay readable).
            const shade = 0.92 + d * 0.16;
            rgb = [rgb[0] * shade, rgb[1] * shade, rgb[2] * shade];
            const i = (y * TILE + x) * 4;
            image.data[i] = rgb[0];
            image.data[i + 1] = rgb[1];
            image.data[i + 2] = rgb[2];
            image.data[i + 3] = 255;
        }
    }
    ctx.putImageData(image, 0, 0);

    // Scattered speckles (pebbles / debris).
    ctx.fillStyle = `rgb(${speckle[0]}, ${speckle[1]}, ${speckle[2]})`;
    for (let i = 0; i < 240; i++) {
        const x = rand() * TILE;
        const y = rand() * TILE;
        const r = 0.5 + rand() * 1.6;
        ctx.globalAlpha = 0.2 + rand() * 0.5;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;

    return Texture.from(canvas);
}

/** Tileable texture for impassable terrain (rock / rift / lava). */
export function generateBlockedTexture(theme: ThemePalette, seed: number): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = TILE;
    canvas.height = TILE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('textures: 2D canvas context unavailable');
    const image = ctx.createImageData(TILE, TILE);

    const noise = createFbmNoise(seed + 991, 5);
    const a = hexToRgb(theme.blockedA);
    const b = hexToRgb(theme.blockedB);

    for (let y = 0; y < TILE; y++) {
        for (let x = 0; x < TILE; x++) {
            const u = x / TILE;
            const v = y / TILE;
            const n = noise(u, v);
            // Ridged look: fold the noise for crack-like veins.
            const ridge = Math.abs(n - 0.5) * 2;
            const rgb = mix(b, a, ridge);
            const i = (y * TILE + x) * 4;
            image.data[i] = rgb[0];
            image.data[i + 1] = rgb[1];
            image.data[i + 2] = rgb[2];
            image.data[i + 3] = 255;
        }
    }
    ctx.putImageData(image, 0, 0);
    return Texture.from(canvas);
}

/** Tileable texture for water / rivers with directional flow streaks. */
export function generateWaterTexture(theme: ThemePalette, seed: number): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = TILE;
    canvas.height = TILE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('textures: 2D canvas context unavailable');
    const image = ctx.createImageData(TILE, TILE);

    const noise = createFbmNoise(seed + 4401, 4);
    const streak = createFbmNoise(seed + 8803, 3);
    const a = hexToRgb(theme.waterA);
    const b = hexToRgb(theme.waterB);
    const hi = hexToRgb(theme.waterHighlight);

    for (let y = 0; y < TILE; y++) {
        for (let x = 0; x < TILE; x++) {
            const u = x / TILE;
            const v = y / TILE;
            // Stretch noise along X so streaks read as flow lines when scrolling.
            const n = noise(u * 0.55, v);
            const s = streak((u * 2.2) % 1, v * 0.35);
            let rgb = mix(a, b, 0.3 + n * 0.7);
            const gleam = Math.max(0, s - 0.55) * 2.2;
            rgb = mix(rgb, hi, gleam * 0.55);
            const i = (y * TILE + x) * 4;
            image.data[i] = rgb[0];
            image.data[i + 1] = rgb[1];
            image.data[i + 2] = rgb[2];
            image.data[i + 3] = 255;
        }
    }
    ctx.putImageData(image, 0, 0);
    return Texture.from(canvas);
}

/** Tileable wood-plank texture for bridge decks. */
export function generateBridgeTexture(theme: ThemePalette, seed: number): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = TILE;
    canvas.height = TILE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('textures: 2D canvas context unavailable');
    const image = ctx.createImageData(TILE, TILE);

    const noise = createFbmNoise(seed + 12011, 3);
    const a = hexToRgb(theme.bridgeA);
    const b = hexToRgb(theme.bridgeB);
    const plankH = 18;

    for (let y = 0; y < TILE; y++) {
        for (let x = 0; x < TILE; x++) {
            const plank = Math.floor(y / plankH);
            const localY = y - plank * plankH;
            const seam = localY < 1 || localY >= plankH - 1 ? 0.35 : 1;
            const n = noise(x / TILE, plank * 0.13);
            let rgb = mix(a, b, 0.25 + n * 0.5);
            rgb = [rgb[0] * seam, rgb[1] * seam, rgb[2] * seam];
            // Fine grain along each plank.
            const grain = 0.92 + ((x * 17 + plank * 31) % 7) * 0.02;
            rgb = [rgb[0] * grain, rgb[1] * grain, rgb[2] * grain];
            const i = (y * TILE + x) * 4;
            image.data[i] = rgb[0];
            image.data[i + 1] = rgb[1];
            image.data[i + 2] = rgb[2];
            image.data[i + 3] = 255;
        }
    }
    ctx.putImageData(image, 0, 0);
    return Texture.from(canvas);
}

/** Soft radial scorch decal stamped where shells land. */
export function generateScorchTexture(): Texture {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('textures: 2D canvas context unavailable');
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(10, 8, 6, 0.85)');
    gradient.addColorStop(0.45, 'rgba(16, 12, 9, 0.55)');
    gradient.addColorStop(1, 'rgba(20, 16, 12, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    return Texture.from(canvas);
}

/** Soft radial light used for explosion flashes. */
export function generateGlowTexture(): Texture {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('textures: 2D canvas context unavailable');
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0.5, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.18, 'rgba(255, 245, 200, 0.95)');
    gradient.addColorStop(0.45, 'rgba(255, 170, 60, 0.55)');
    gradient.addColorStop(1, 'rgba(255, 80, 20, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    return Texture.from(canvas);
}

import { describe, expect, it } from 'vitest';
import { ParticleContact } from '#lib/mpm/particleContact.js';

function makeSoa(positions: Array<{ x: number; y: number }>) {
    const count = positions.length;
    const posX = new Float32Array(count);
    const posY = new Float32Array(count);
    const velX = new Float32Array(count);
    const velY = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        posX[i] = positions[i]!.x;
        posY[i] = positions[i]!.y;
    }
    return { count, posX, posY, velX, velY };
}

describe('ParticleContact', () => {
    const n = 40;
    const restCells = 1;

    it('separates coincident particles', () => {
        const contact = new ParticleContact({
            n,
            maxParticles: 8,
            contactRestCells: restCells,
            contactStiffness: 0.8,
            topGutterCells: 4
        });
        const soa = makeSoa([
            { x: 0.5, y: 0.5 },
            { x: 0.5, y: 0.5 }
        ]);
        contact.apply(soa, () => false);
        const dx = soa.posX[0]! - soa.posX[1]!;
        const dy = soa.posY[0]! - soa.posY[1]!;
        expect(Math.hypot(dx, dy)).toBeGreaterThan(1e-4);
    });

    it('pushes overlapping particles toward rest spacing', () => {
        const contact = new ParticleContact({
            n,
            maxParticles: 8,
            contactRestCells: restCells,
            contactStiffness: 1,
            topGutterCells: 4
        });
        const rest = restCells / n;
        const soa = makeSoa([
            { x: 0.5, y: 0.5 },
            { x: 0.5 + rest * 0.2, y: 0.5 }
        ]);
        const before = Math.hypot(soa.posX[0]! - soa.posX[1]!, soa.posY[0]! - soa.posY[1]!);
        contact.apply(soa, () => false);
        const after = Math.hypot(soa.posX[0]! - soa.posX[1]!, soa.posY[0]! - soa.posY[1]!);
        expect(after).toBeGreaterThan(before);
        expect(after).toBeLessThanOrEqual(rest + 1e-6);
    });

    it('does not push through blocked occupancy', () => {
        const contact = new ParticleContact({
            n,
            maxParticles: 8,
            contactRestCells: restCells,
            contactStiffness: 1,
            topGutterCells: 4
        });
        const wallX = 0.52;
        const soa = makeSoa([
            { x: 0.5, y: 0.5 },
            { x: 0.505, y: 0.5 }
        ]);
        contact.apply(soa, (x) => x >= wallX);
        expect(soa.posX[0]!).toBeLessThan(wallX);
        expect(soa.posX[1]!).toBeLessThan(wallX);
    });
});

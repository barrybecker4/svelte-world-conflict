import { describe, expect, it } from 'vitest';
import {
    packParticleSoup,
    packSoupBase64,
    unpackParticleSoup,
    unpackSoupBase64
} from '#lib/mpm/pack.js';

describe('pack soup', () => {
    it('roundtrips positions and colors', () => {
        const count = 3;
        const posX = new Float32Array([0.1, 0.5, 0.9]);
        const posY = new Float32Array([0.2, 0.4, 0.8]);
        const color = new Uint8Array([0, 1, 2]);
        const packed = packParticleSoup(count, posX, posY, color);
        const out = unpackParticleSoup(packed);
        expect(out.count).toBe(3);
        expect(out.color[0]).toBe(0);
        expect(out.color[1]).toBe(1);
        expect(out.color[2]).toBe(2);
        expect(out.x[0]!).toBeCloseTo(0.1, 2);
        expect(out.y[1]!).toBeCloseTo(0.4, 2);
        expect(out.x[2]!).toBeCloseTo(0.9, 2);
    });

    it('roundtrips empty soup via base64', () => {
        const b64 = packSoupBase64(0, new Float32Array(0), new Float32Array(0), new Uint8Array(0));
        const out = unpackSoupBase64(b64);
        expect(out.count).toBe(0);
    });

    it('throws on odd-length packed bytes', () => {
        expect(() => unpackParticleSoup(new Uint8Array(3))).toThrow(/multiple of 4/);
        expect(() => unpackParticleSoup(new Uint8Array(5))).toThrow(/multiple of 4/);
    });
});

import { describe, it, expect } from 'vitest';
import { wallFillStyle, wallStrokeStyle } from './wallStyles';

describe('wallStyles', () => {
    it('uses gray fill for healthy walls', () => {
        expect(wallFillStyle(1)).toContain('100');
        expect(wallFillStyle(1)).toContain('116');
        expect(wallFillStyle(1)).not.toContain('251');
    });

    it('uses darker gray fill for damaged walls, not orange', () => {
        const damaged = wallFillStyle(0.5);
        expect(damaged).toContain('65');
        expect(damaged).not.toContain('251');
        expect(damaged).not.toContain('146');
        expect(damaged).not.toContain('60');
    });

    it('uses gray stroke for damaged walls', () => {
        const stroke = wallStrokeStyle(0.5);
        expect(stroke).not.toContain('253');
        expect(stroke).not.toContain('186');
    });
});

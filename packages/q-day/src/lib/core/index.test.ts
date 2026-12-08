import { describe, expect, it } from 'vitest';
import { PACKAGE_NAME } from './index';

describe('q-day core stub', () => {
    it('exports the package name', () => {
        expect(PACKAGE_NAME).toBe('q-day');
    });
});

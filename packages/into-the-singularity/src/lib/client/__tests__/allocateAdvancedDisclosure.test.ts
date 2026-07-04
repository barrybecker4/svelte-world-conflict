import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { loadAllocateAdvancedDisclosure, saveAllocateAdvancedDisclosure } from '../allocateAdvancedDisclosure';

describe('allocateAdvancedDisclosure', () => {
    let localStorageMock: Record<string, string>;

    beforeEach(() => {
        localStorageMock = {};
        vi.stubGlobal('localStorage', {
            getItem: (key: string) => localStorageMock[key] ?? null,
            setItem: (key: string, value: string) => {
                localStorageMock[key] = value;
            },
            removeItem: (key: string) => {
                delete localStorageMock[key];
            }
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('defaults to collapsed', () => {
        expect(loadAllocateAdvancedDisclosure()).toEqual({ open: false });
    });

    it('persists and reloads', () => {
        saveAllocateAdvancedDisclosure({ open: true });
        expect(JSON.parse(localStorageMock['its_allocate_advanced']!)).toEqual({ open: true });
        expect(loadAllocateAdvancedDisclosure()).toEqual({ open: true });
    });
});

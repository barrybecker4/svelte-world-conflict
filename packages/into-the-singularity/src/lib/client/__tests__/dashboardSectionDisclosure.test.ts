import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
    loadDashboardSectionDisclosure,
    saveDashboardSectionDisclosure
} from '../dashboardSectionDisclosure';

describe('dashboardSectionDisclosure', () => {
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

    it('defaults to all open', () => {
        expect(loadDashboardSectionDisclosure()).toEqual({
            financials: true,
            credit: true,
            world: true
        });
    });

    it('persists and reloads', () => {
        saveDashboardSectionDisclosure({
            financials: false,
            credit: true,
            world: false
        });
        expect(JSON.parse(localStorageMock['its_dashboard_sections']!)).toEqual({
            financials: false,
            credit: true,
            world: false
        });
        expect(loadDashboardSectionDisclosure()).toEqual({
            financials: false,
            credit: true,
            world: false
        });
    });
});

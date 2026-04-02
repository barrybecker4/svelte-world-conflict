import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { loadCompanyPageSectionDisclosure, saveCompanyPageSectionDisclosure } from '../companyPageSectionDisclosure';

describe('companyPageSectionDisclosure', () => {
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

    it('defaults financial metrics to collapsed', () => {
        expect(loadCompanyPageSectionDisclosure()).toEqual({
            financialMetricsOpen: false
        });
    });

    it('persists and reloads', () => {
        saveCompanyPageSectionDisclosure({
            financialMetricsOpen: true
        });
        expect(JSON.parse(localStorageMock['its_company_page_sections']!)).toEqual({
            financialMetricsOpen: true
        });
        expect(loadCompanyPageSectionDisclosure()).toEqual({
            financialMetricsOpen: true
        });
    });
});

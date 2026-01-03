import { describe, it, expect, beforeEach } from 'vitest';
import { get } from 'svelte/store';
import { currencyMode, toggleCurrencyMode, setCurrencyMode } from '../currencyDisplay';

describe('currencyDisplay store', () => {
    beforeEach(() => {
        // Reset to default state
        setCurrencyMode('fiat');
    });

    it('should initialize with fiat mode', () => {
        expect(get(currencyMode)).toBe('fiat');
    });

    it('should toggle from fiat to bitcoin', () => {
        toggleCurrencyMode();
        expect(get(currencyMode)).toBe('bitcoin');
    });

    it('should toggle from bitcoin to fiat', () => {
        setCurrencyMode('bitcoin');
        toggleCurrencyMode();
        expect(get(currencyMode)).toBe('fiat');
    });

    it('should set currency mode directly', () => {
        setCurrencyMode('bitcoin');
        expect(get(currencyMode)).toBe('bitcoin');
        
        setCurrencyMode('fiat');
        expect(get(currencyMode)).toBe('fiat');
    });

    it('should be reactive to changes', () => {
        const values: string[] = [];
        const unsubscribe = currencyMode.subscribe(value => {
            values.push(value);
        });

        setCurrencyMode('bitcoin');
        setCurrencyMode('fiat');
        toggleCurrencyMode();
        toggleCurrencyMode();

        unsubscribe();

        // Should have initial value + all changes
        expect(values.length).toBeGreaterThan(1);
        expect(values).toContain('fiat');
        expect(values).toContain('bitcoin');
    });
});


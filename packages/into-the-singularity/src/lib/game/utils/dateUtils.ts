// Date utility functions

import { DAYS_PER_WEEK } from '../constants/gameConstants';
import type { EventDuration } from '../types';

/**
 * Ensure a value is a Date object, converting from string if needed
 * Throws error if conversion fails (fail fast approach)
 */
export function ensureDate(date: Date | string | undefined): Date {
    if (date instanceof Date) {
        return date;
    }
    if (typeof date === 'string') {
        const parsed = new Date(date);
        if (isNaN(parsed.getTime())) {
            throw new Error(`Invalid date string: ${date}`);
        }
        return parsed;
    }
    throw new Error('Date is required but was undefined');
}

/**
 * Add days to a date
 */
export function addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
}

/**
 * Get day of year (1-365/366)
 */
export function getDayOfYear(date: Date): number {
    const start = new Date(date.getFullYear(), 0, 0);
    const diff = date.getTime() - start.getTime();
    return Math.floor(diff / (1000 * 60 * 60 * 24));
}

/**
 * Calculate days between two dates
 */
export function daysBetween(startDate: Date, endDate: Date): number {
    return Math.floor((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Check if enough time has passed for quarterly update (3 months = ~91 days)
 */
export function shouldUpdateQuarterly(lastUpdate: Date | string | undefined, currentDate: Date): boolean {
    if (!lastUpdate) return true;
    const lastUpdateDate = ensureDate(lastUpdate);
    return daysBetween(lastUpdateDate, currentDate) >= 91;
}

/**
 * Check if enough time has passed for monthly update (30 days)
 */
export function shouldUpdateMonthly(lastUpdate: Date | string | undefined, currentDate: Date): boolean {
    if (!lastUpdate) return true;
    const lastUpdateDate = ensureDate(lastUpdate);
    return daysBetween(lastUpdateDate, currentDate) >= 30;
}

/**
 * Check if enough time has passed for annual update (365 days)
 */
export function shouldUpdateAnnually(lastUpdate: Date | string | undefined, currentDate: Date): boolean {
    if (!lastUpdate) return true;
    const lastUpdateDate = ensureDate(lastUpdate);
    return daysBetween(lastUpdateDate, currentDate) >= 365;
}

/**
 * Check if enough time has passed for Fed meeting (6 weeks = 42 days)
 */
export function shouldUpdateFedMeeting(lastUpdate: Date | string | undefined, currentDate: Date): boolean {
    if (!lastUpdate) return true;
    const lastUpdateDate = ensureDate(lastUpdate);
    return daysBetween(lastUpdateDate, currentDate) >= 42;
}

/**
 * Calculate end date from duration
 */
export function calculateEndDate(startDate: Date, duration: EventDuration): Date | null {
    if (duration.type === 'instant') {
        return null;
    }

    const endDate = new Date(startDate);

    switch (duration.type) {
        case 'days':
            endDate.setDate(endDate.getDate() + duration.count);
            break;
        case 'weeks':
            endDate.setDate(endDate.getDate() + duration.count * DAYS_PER_WEEK);
            break;
        case 'months':
            endDate.setMonth(endDate.getMonth() + duration.count);
            break;
        case 'years':
            endDate.setFullYear(endDate.getFullYear() + duration.count);
            break;
    }

    return endDate;
}

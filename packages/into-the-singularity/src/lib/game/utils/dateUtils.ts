// Date utility functions

import { DAYS_PER_WEEK } from '../constants/gameConstants';
import type { EventDuration } from '../types';
import { deserializeDate } from './serializationUtils';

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

function shouldUpdateAfterDays(lastUpdate: Date | string | undefined, currentDate: Date, minDays: number): boolean {
    if (!lastUpdate) return true;
    const lastUpdateDate = deserializeDate(lastUpdate);
    return daysBetween(lastUpdateDate, currentDate) >= minDays;
}

export function shouldUpdateQuarterly(lastUpdate: Date | string | undefined, currentDate: Date): boolean {
    return shouldUpdateAfterDays(lastUpdate, currentDate, 91);
}

export function shouldUpdateMonthly(lastUpdate: Date | string | undefined, currentDate: Date): boolean {
    return shouldUpdateAfterDays(lastUpdate, currentDate, 30);
}

export function shouldUpdateAnnually(lastUpdate: Date | string | undefined, currentDate: Date): boolean {
    return shouldUpdateAfterDays(lastUpdate, currentDate, 365);
}

export function shouldUpdateFedMeeting(lastUpdate: Date | string | undefined, currentDate: Date): boolean {
    return shouldUpdateAfterDays(lastUpdate, currentDate, 42);
}

/**
 * Resolve `years_random` to a concrete `years` duration (integer years in [min, max] inclusive).
 */
export function resolveYearsRandomDuration(
    duration: EventDuration,
    random01: () => number = Math.random
): { concrete: EventDuration; yearsPicked: number | null } {
    if (duration.type !== 'years_random') {
        if (duration.type === 'years') {
            return { concrete: duration, yearsPicked: duration.count };
        }
        return { concrete: duration, yearsPicked: null };
    }
    const { min, max } = duration;
    const span = max - min + 1;
    const years = Math.floor(random01() * span) + min;
    return { concrete: { type: 'years', count: years }, yearsPicked: years };
}

/**
 * Calculate end date from duration
 */
export function calculateEndDate(startDate: Date, duration: EventDuration): Date | null {
    if (duration.type === 'instant') {
        return null;
    }
    if (duration.type === 'years_random') {
        throw new Error('calculateEndDate: resolve years_random via resolveYearsRandomDuration before calling');
    }

    const endDate = new Date(startDate);
    // setMonth/setFullYear can shift the day (e.g. Jan 31 + 1 month); standard JS Date behavior.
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

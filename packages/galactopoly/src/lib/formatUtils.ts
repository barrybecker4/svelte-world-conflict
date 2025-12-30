/**
 * Formatting utilities for displaying game values
 */

/**
 * Formats a number as credits with locale-specific formatting (e.g., 2,300 instead of 2300)
 * @param credits - The number of credits to format
 * @returns Formatted string with locale-specific number formatting
 */
export function formatCredits(credits: number): string {
    return '$' + credits.toLocaleString();
}


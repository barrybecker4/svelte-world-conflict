/**
 * Game ID generation utilities
 */

import { v4 as uuidv4 } from 'uuid';

/**
 * Generate a short game ID with optional prefix
 * Format: {prefix}-{8chars} or just {8chars} if no prefix
 *
 * @param prefix - Optional 2-3 character prefix (e.g., 'gc', 'wc', 'its', 'gp')
 * @returns Short game ID (11-12 chars with prefix, 8 chars without)
 *
 * @example
 * generateShortGameId('gc') // 'gc-c3ac595a'
 * generateShortGameId('wc') // 'wc-c3ac595a'
 * generateShortGameId()     // 'c3ac595a'
 */
export function generateShortGameId(prefix: string = ''): string {
    const shortId = uuidv4().replace(/-/g, '').substring(0, 12);
    return prefix ? `${prefix}-${shortId}` : shortId;
}

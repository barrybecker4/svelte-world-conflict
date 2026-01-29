/**
 * Utilities for building and parsing log messages with token placeholders and colored property names.
 * Server builds messages with {{TOKEN:slotIndex}} after player names; client parses and renders TokenIcon.
 */

import { getPropertyColorHex } from '$lib/game/mechanics/propertyUtils';

/** Placeholder pattern for token icon: {{TOKEN:slotIndex}} */
const TOKEN_PLACEHOLDER_REGEX = /\{\{TOKEN:(\d+)\}\}/g;

/**
 * Format a player name for the event log with token placeholder (server-side).
 * Client will replace {{TOKEN:n}} with TokenIcon.
 */
export function formatPlayerNameForLog(name: string, slotIndex: number): string {
    return `<strong>${escapeHtml(name)}</strong> {{TOKEN:${slotIndex}}}`;
}

/**
 * Format a property name for the event log with solar system/spaceport/utility color (server-side).
 */
export function formatPropertyNameForLog(name: string, propertyId: number | undefined): string {
    const hex = getPropertyColorHex(propertyId);
    return `<span style="color:${hex}">${escapeHtml(name)}</span>`;
}

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * Parse a log message into segments for rendering (client-side).
 * Returns array of strings (HTML) and { type: 'token', slot: number } for TokenIcon placement.
 */
export function parseLogMessageWithTokens(
    message: string
): (string | { type: 'token'; slot: number })[] {
    const segments: (string | { type: 'token'; slot: number })[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    const re = new RegExp(TOKEN_PLACEHOLDER_REGEX.source, 'g');
    while ((match = re.exec(message)) !== null) {
        if (match.index > lastIndex) {
            segments.push(message.slice(lastIndex, match.index));
        }
        segments.push({ type: 'token', slot: parseInt(match[1], 10) });
        lastIndex = re.lastIndex;
    }
    if (lastIndex < message.length) {
        segments.push(message.slice(lastIndex));
    }
    return segments.length > 0 ? segments : [message];
}

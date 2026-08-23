import { describe, expect, it } from 'vitest';
import {
    SESSION_IDLE_ALARM_MS,
    SESSION_IDLE_TIMEOUT_MS,
    type SessionAttachment
} from './types';

describe('session idle / hibernation constants', () => {
    it('sweeps idle sockets on a short alarm interval vs long idle timeout', () => {
        expect(SESSION_IDLE_TIMEOUT_MS).toBe(15 * 60 * 1000);
        expect(SESSION_IDLE_ALARM_MS).toBe(60 * 1000);
        expect(SESSION_IDLE_ALARM_MS).toBeLessThan(SESSION_IDLE_TIMEOUT_MS);
    });

    it('session attachment shape is JSON-serializable for WebSocket attachments', () => {
        const attachment: SessionAttachment = {
            sessionId: 'abc',
            gameId: 'game-1',
            slotIndex: 2,
            lastActivity: 1_700_000_000_000
        };
        expect(JSON.parse(JSON.stringify(attachment))).toEqual(attachment);
    });
});

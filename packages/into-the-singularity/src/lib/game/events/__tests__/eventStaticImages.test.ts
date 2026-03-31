import { existsSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';
import { BLACK_SWAN_EVENTS } from '../definitions';

const packageRoot = join(fileURLToPath(new URL('.', import.meta.url)), '../../../../..');
const eventsImageDir = join(packageRoot, 'static/events');

describe('black swan event static images', () => {
    it('has a JPEG for every catalog id', () => {
        const ids = new Set(BLACK_SWAN_EVENTS.map(e => e.id));
        expect(ids.size).toBe(BLACK_SWAN_EVENTS.length);

        for (const id of ids) {
            const path = join(eventsImageDir, `${id}.jpg`);
            expect(existsSync(path), `Missing ${id}.jpg under static/events/`).toBe(true);
        }
    });
});

import { existsSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';
import { TECH_MILESTONES } from '../techTreeMilestonesData';

const packageRoot = join(fileURLToPath(new URL('.', import.meta.url)), '../../../../..');
const techImageDir = join(packageRoot, 'static/events/tech');

describe('tech milestone static images', () => {
    it('has a JPEG for every milestone id', () => {
        const ids = new Set(TECH_MILESTONES.map(m => m.id));
        expect(ids.size).toBe(TECH_MILESTONES.length);

        for (const id of ids) {
            const path = join(techImageDir, `${id}.jpg`);
            expect(existsSync(path), `Missing ${id}.jpg under static/events/tech/`).toBe(true);
        }
    });
});

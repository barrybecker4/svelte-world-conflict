import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = join(import.meta.dirname, '../../../..');

function findJoinRoutes(dir: string): string[] {
    const entries = readdirSync(dir);
    const results: string[] = [];
    for (const entry of entries) {
        const fullPath = join(dir, entry);
        const stat = statSync(fullPath);
        if (stat.isDirectory()) {
            results.push(...findJoinRoutes(fullPath));
            continue;
        }
        if (fullPath.endsWith('/join/+server.ts')) {
            results.push(fullPath);
        }
    }
    return results;
}

function joinRouteViolatesContract(source: string): boolean {
    if (!source.includes('lobbyGameUpdated')) {
        return false;
    }
    if (source.includes('notifyLobbyRosterChange')) {
        return false;
    }
    if (/WebSocketNotifications\.(gameUpdate|playerJoined)/.test(source)) {
        return false;
    }
    return true;
}

describe('waiting room join notify contract', () => {
    it('join routes that update the lobby also notify the in-game waiting room', () => {
        const joinRoutes = findJoinRoutes(join(REPO_ROOT, 'packages'));

        expect(joinRoutes.length).toBeGreaterThan(0);

        const violations: string[] = [];
        for (const file of joinRoutes) {
            const source = readFileSync(file, 'utf8');
            if (joinRouteViolatesContract(source)) {
                violations.push(file.replace(`${REPO_ROOT}/`, ''));
            }
        }

        expect(violations).toEqual([]);
    });
});

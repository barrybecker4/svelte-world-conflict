import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = join(import.meta.dirname, '../../../..');

function findRoutes(dir: string, suffix: string): string[] {
    const entries = readdirSync(dir);
    const results: string[] = [];
    for (const entry of entries) {
        const fullPath = join(dir, entry);
        const stat = statSync(fullPath);
        if (stat.isDirectory()) {
            results.push(...findRoutes(fullPath, suffix));
            continue;
        }
        if (fullPath.endsWith(suffix)) {
            results.push(fullPath);
        }
    }
    return results;
}

function joinRouteViolatesContract(source: string): boolean {
    if (!source.includes('lobbyGameUpdated')) {
        return false;
    }
    if (source.includes('notifyLobbyRosterChange') || source.includes('notifyRosterChange')) {
        return false;
    }
    if (/WebSocketNotifications\.(gameUpdate|playerJoined)/.test(source)) {
        return false;
    }
    return true;
}

function usesWaitingRoomNotifySeam(source: string): boolean {
    return (
        source.includes('notifyRosterChange') ||
        source.includes('notifyLobbyRosterChange')
    );
}

describe('waiting room notify contract', () => {
    it('join routes that update the lobby also notify the in-game waiting room', () => {
        const joinRoutes = findRoutes(join(REPO_ROOT, 'packages'), '/join/+server.ts');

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

    it('host-start handlers use the Waiting room notify Seam', () => {
        const startRoutes = findRoutes(join(REPO_ROOT, 'packages'), '/start/+server.ts').filter(
            file => {
                const source = readFileSync(file, 'utf8');
                return source.includes('createHostStartHandler');
            }
        );

        expect(startRoutes.length).toBeGreaterThan(0);

        const violations = startRoutes
            .filter(file => !usesWaitingRoomNotifySeam(readFileSync(file, 'utf8')))
            .map(file => file.replace(`${REPO_ROOT}/`, ''));

        expect(violations).toEqual([]);
    });

    it('leave-pending handlers use the Waiting room notify Seam', () => {
        const leaveRoutes = findRoutes(join(REPO_ROOT, 'packages'), '/leave/+server.ts').filter(
            file => {
                const source = readFileSync(file, 'utf8');
                return source.includes('createLeavePendingGameHandler');
            }
        );

        expect(leaveRoutes.length).toBeGreaterThan(0);

        const violations = leaveRoutes
            .filter(file => !usesWaitingRoomNotifySeam(readFileSync(file, 'utf8')))
            .map(file => file.replace(`${REPO_ROOT}/`, ''));

        expect(violations).toEqual([]);
    });

    it('arena join-pending handlers use the Waiting room notify Seam', () => {
        const joinRoutes = findRoutes(join(REPO_ROOT, 'packages'), '/join/+server.ts').filter(
            file => {
                const source = readFileSync(file, 'utf8');
                return source.includes('createJoinPendingGameHandler');
            }
        );

        expect(joinRoutes.length).toBeGreaterThan(0);

        const violations = joinRoutes
            .filter(file => !usesWaitingRoomNotifySeam(readFileSync(file, 'utf8')))
            .map(file => file.replace(`${REPO_ROOT}/`, ''));

        expect(violations).toEqual([]);
    });

    it('arena host-start handlers use the Waiting room notify Seam', () => {
        const startRoutes = findRoutes(join(REPO_ROOT, 'packages'), '/start/+server.ts').filter(
            file => {
                const source = readFileSync(file, 'utf8');
                return source.includes('createArenaHostStartHandler');
            }
        );

        expect(startRoutes.length).toBeGreaterThan(0);

        const violations = startRoutes
            .filter(file => !usesWaitingRoomNotifySeam(readFileSync(file, 'utf8')))
            .map(file => file.replace(`${REPO_ROOT}/`, ''));

        expect(violations).toEqual([]);
    });
});

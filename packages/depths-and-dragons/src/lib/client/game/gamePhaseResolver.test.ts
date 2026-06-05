import { describe, expect, it } from 'vitest';
import {
    needsSyncPoll,
    resolveLoadGamePhase,
    syncPollIntervalMs
} from './gamePhaseResolver';
import { resolveHomeNewGameNavigation, resolveJoinByGameIdStatus } from '../homeNavigation';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';

describe('resolveLoadGamePhase', () => {
    it('returns pending for lobby games', () => {
        const game = createNewGameRecord('dnd-lobby', 'Host', 2, PLAYER_COLORS);
        const action = resolveLoadGamePhase(game, 'loading', false, 0, 0, null, undefined);
        expect(action.type).toBe('pending');
    });

    it('noops silent loads during pick player', () => {
        const game = createNewGameRecord('dnd-lobby', 'Host', 2, PLAYER_COLORS);
        const action = resolveLoadGamePhase(game, 'pickPlayer', true, 0, 0, null, undefined);
        expect(action.type).toBe('noop');
    });
});

describe('needsSyncPoll', () => {
    it('polls in waiting phase', () => {
        expect(
            needsSyncPoll({
                uiPhase: 'waiting',
                sessionConnected: true,
                playWsConnected: true,
                dmPhase: 'idle'
            })
        ).toBe(true);
    });
});

describe('syncPollIntervalMs', () => {
    it('uses faster interval in waiting phase', () => {
        expect(
            syncPollIntervalMs({
                uiPhase: 'waiting',
                sessionConnected: false,
                playWsConnected: false,
                dmPhase: 'idle'
            })
        ).toBe(2000);
    });
});

describe('home navigation helpers', () => {
    it('routes unverified users to login', () => {
        expect(
            resolveHomeNewGameNavigation({ emailVerified: false, isEntitled: true })
        ).toBe('/login?next=/configure');
    });

    it('routes active games directly to game page', () => {
        expect(resolveJoinByGameIdStatus('ACTIVE', 1).type).toBe('goToGame');
    });
});

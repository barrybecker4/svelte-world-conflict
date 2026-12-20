import { describe, expect, it } from 'vitest';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';
import { createRematchRecord, isSeatedPlayer, markRematchArrival } from './rematch';
import type { GameRecord } from '@dnd/game-core/types';

function completedSource(humans: number): GameRecord {
    const game = createNewGameRecord('dnd-old', 'Host', humans, PLAYER_COLORS, 'sunless-citadel', {
        difficulty: 'hard'
    });
    game.status = 'COMPLETED';
    game.playerSetups = {
        0: { characterName: 'Host', race: 'Human', charClass: 'Fighter', gender: 'Male' }
    };
    if (humans > 1) {
        game.players[1] = { ...game.players[1]!, name: 'Guest' };
        game.playerSetups[1] = { characterName: 'Guest', race: 'Elf', charClass: 'Wizard', gender: 'Female' };
    }
    game.dnd.sheets = {
        0: {
            id: '0',
            ownerSlot: 0,
            name: 'Host',
            class: 'Fighter',
            race: 'Human',
            gender: 'Male'
        } as GameRecord['dnd']['sheets'][string]
    };
    game.slotClaims = { 0: 'claim-host' };
    return game;
}

describe('createRematchRecord', () => {
    it('keeps solo rematches pending so the host can start', () => {
        const rematch = createRematchRecord(completedSource(1), 'dnd-new-solo', 100);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.dnd.scenarioId).toBe('sunless-citadel');
        expect(rematch.dnd.difficulty).toBe('hard');
        expect(rematch.playerSetups?.[0]?.charClass).toBe('Fighter');
        expect(rematch.rematchArrivedSlots).toEqual([]);
        expect(rematch.slotClaims?.[0]).toBe('claim-host');
    });

    it('keeps named seats for multiplayer rematches', () => {
        const rematch = createRematchRecord(completedSource(2), 'dnd-new-duo', 100);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.players.map(p => p.name)).toEqual(['Host', 'Guest']);
        expect(rematch.playerSetups?.[1]?.race).toBe('Elf');
        expect(Object.keys(rematch.dnd.sheets)).toHaveLength(0);
    });
});

describe('markRematchArrival', () => {
    it('records arrivals without auto-starting', () => {
        const rematch = createRematchRecord(completedSource(2), 'dnd-new-duo', 1000);
        expect(markRematchArrival(rematch, 0, 1001).started).toBe(false);
        const second = markRematchArrival(rematch, 1, 1002);
        expect(second.started).toBe(false);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([0, 1]);
    });

    it('is idempotent for a slot that already arrived', () => {
        const rematch = createRematchRecord(completedSource(2), 'dnd-new-duo', 1000);
        markRematchArrival(rematch, 0, 1001);
        const again = markRematchArrival(rematch, 0, 1002);
        expect(again.alreadyArrived).toBe(true);
        expect(again.started).toBe(false);
    });
});

describe('isSeatedPlayer', () => {
    it('requires a named seat', () => {
        const game = completedSource(2);
        game.status = 'PENDING';
        game.players[1] = { ...game.players[1]!, name: '' };
        expect(isSeatedPlayer(game, 0)).toBe(true);
        expect(isSeatedPlayer(game, 1)).toBe(false);
    });
});

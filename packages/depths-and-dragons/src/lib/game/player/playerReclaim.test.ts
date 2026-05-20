import { describe, expect, it } from 'vitest';
import {
    characterLabelForSlot,
    claimablePlayerSlots,
    isClaimablePlayerSlot,
    resolveRejoinSession
} from './playerReclaim';
import type { GameRecord } from '../types';

function game(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'g1',
        status: 'PAUSED',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [
            { slotIndex: 0, name: 'Alice', color: '#f00' },
            { slotIndex: 1, name: 'Bob', color: '#00f' },
            { slotIndex: 2, name: 'Carol', color: '#0f0' },
            { slotIndex: 3, name: 'DM Bot', color: '#999', isAI: true }
        ],
        dnd: {
            scenarioId: 'test',
            sheets: {
                '0': {
                    id: '0',
                    ownerSlot: 0,
                    name: 'Alice',
                    class: 'Fighter',
                    race: 'Human',
                    gender: 'female',
                    level: 1,
                    hp: { current: 8, max: 8 },
                    ac: 14,
                    abilities: { STR: 16, DEX: 12, CON: 14, INT: 10, WIS: 11, CHA: 9 },
                    savingThrows: [],
                    skills: [],
                    inventory: [],
                    spells: [],
                    spellSlots: { byLevel: {} },
                    languages: [],
                    features: [],
                    conditions: [],
                    xp: 0,
                    gold: 0,
                    notes: ''
                }
            },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now(),
        ...overrides
    };
}

describe('playerReclaim', () => {
    it('lists human occupied slots only', () => {
        expect(claimablePlayerSlots(game())).toEqual([0, 1, 2]);
    });

    it('validates claimable slots', () => {
        const g = game();
        expect(isClaimablePlayerSlot(g, 0)).toBe(true);
        expect(isClaimablePlayerSlot(g, 3)).toBe(false);
    });

    it('returns saved slot when it is not actively connected', () => {
        const resolution = resolveRejoinSession(game(), 1, null, 'new-claim');
        expect(resolution).toEqual({ type: 'ready', slotIndex: 1, claimId: 'new-claim' });
    });

    it('returns owned slot when claim id already matches server state', () => {
        const g = game({ slotClaims: { '1': 'claim-b' } });
        const resolution = resolveRejoinSession(g, null, 'claim-b', 'new-claim');
        expect(resolution).toEqual({ type: 'ready', slotIndex: 1, claimId: 'claim-b' });
    });

    it('offers disconnected adventurers when reconnecting anonymously', () => {
        const now = Date.now();
        const g = game({
            slotClaims: { '0': 'claim-a', '1': 'claim-b', '2': 'claim-c' },
            connectedSlots: { '0': true, '1': true },
            connectedAt: { '0': now, '1': now }
        });
        const resolution = resolveRejoinSession(g, null, null, 'claim-new');
        expect(resolution).toEqual({
            type: 'ready',
            slotIndex: 2,
            claimId: 'claim-new'
        });
    });

    it('auto-selects the only disconnected adventurer', () => {
        const now = Date.now();
        const g = game({
            slotClaims: { '1': 'claim-b', '2': 'claim-c' },
            connectedSlots: { '1': true, '2': true },
            connectedAt: { '1': now, '2': now }
        });
        const resolution = resolveRejoinSession(g, null, null, 'claim-a');
        expect(resolution).toEqual({ type: 'ready', slotIndex: 0, claimId: 'claim-a' });
    });

    it('reports full only when every adventurer is actively connected', () => {
        const now = Date.now();
        const g = game({
            slotClaims: { '0': 'claim-a', '1': 'claim-b', '2': 'claim-c' },
            connectedSlots: { '0': true, '1': true, '2': true },
            connectedAt: { '0': now, '1': now, '2': now }
        });
        const resolution = resolveRejoinSession(g, null, null, 'claim-late');
        expect(resolution).toEqual({ type: 'full', claimId: 'claim-late' });
    });

    it('allows rejoin with saved slot when presence is stale but claim matches', () => {
        const g = game({
            slotClaims: { '1': 'claim-b' },
            connectedSlots: { '1': true }
        });
        const resolution = resolveRejoinSession(g, 1, 'claim-b', 'claim-new');
        expect(resolution).toEqual({ type: 'ready', slotIndex: 1, claimId: 'claim-b' });
    });

    it('does not report full when connected flags are stale', () => {
        const g = game({
            slotClaims: { '0': 'claim-a', '1': 'claim-b', '2': 'claim-c' },
            connectedSlots: { '0': true, '1': true, '2': true }
        });
        const resolution = resolveRejoinSession(g, null, null, 'claim-late');
        expect(resolution.type).not.toBe('full');
    });

    it('still allows the last player when lobby claims exist but nobody is connected', () => {
        const g = game({
            slotClaims: { '0': 'claim-a', '1': 'claim-b', '2': 'claim-c' }
        });
        const resolution = resolveRejoinSession(g, null, null, 'claim-late');
        expect(resolution.type).not.toBe('full');
        expect(resolution.type === 'pick' ? resolution.availableSlots : []).toEqual([0, 1, 2]);
    });

    it('formats character labels from sheet when setup is gone', () => {
        expect(characterLabelForSlot(game(), 0)).toBe('Alice · Human Fighter');
    });

    it('prefers lobby setup label when present', () => {
        const g = game({
            playerSetups: {
                '1': {
                    characterName: 'Bob',
                    race: 'Elf',
                    charClass: 'Wizard',
                    gender: 'Male'
                }
            }
        });
        expect(characterLabelForSlot(g, 1)).toBe('Bob · Elf Wizard (Male)');
    });
});

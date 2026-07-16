import { describe, expect, it } from 'vitest';
import type { ChatMessage, CharacterSheet, GameRecord } from '../../types';
import { validatePartySplit } from './validatePartyAndMovement';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';

function gameWithParty(sheets: Record<string, CharacterSheet>): GameRecord {
    const slots = Object.keys(sheets).map(k => parseInt(k, 10));
    return {
        gameId: 'split-validate',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'crypt-of-the-ember-king',
            sheets,
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            party: {
                groups: [
                    {
                        id: 'main',
                        memberSlots: slots,
                        threadId: 'main',
                        visibleThreadIds: ['main']
                    }
                ]
            }
        }
    };
}

describe('validatePartySplit', () => {
    it('allows one-sided departure splits from a single actor', () => {
        const sheets: Record<string, CharacterSheet> = {
            '0': { ownerSlot: 0, name: 'Barry' } as CharacterSheet,
            '1': { ownerSlot: 1, name: 'Ricky Boy' } as CharacterSheet
        };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            partyLayout: {
                split: {
                    groups: [
                        {
                            sheetIds: ['0'],
                            actionText: 'Barry travels west and leaves the others behind'
                        },
                        { sheetIds: ['1'], actionText: 'remain in current room' }
                    ]
                }
            }
        };
        const userBatch: ChatMessage[] = [
            {
                id: 'm1',
                kind: 'action',
                authorSlot: 0,
                text: 'I travel west and leave the others behind',
                createdAt: Date.now(),
                threadId: 'main'
            }
        ];
        expect(validatePartySplit(gameWithParty(sheets), beatPlan, userBatch)).toEqual([]);
    });

    it('still warns on lockpick with waiting allies', () => {
        const sheets: Record<string, CharacterSheet> = {
            '0': { ownerSlot: 0, name: 'Barry' } as CharacterSheet,
            '1': { ownerSlot: 1, name: 'Ricky Boy' } as CharacterSheet
        };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            partyLayout: {
                split: {
                    groups: [
                        { sheetIds: ['0'], actionText: 'pick the lock on the sealed doors' },
                        { sheetIds: ['1'], actionText: 'wait nearby' }
                    ]
                }
            }
        };
        const userBatch: ChatMessage[] = [
            {
                id: 'm1',
                kind: 'action',
                authorSlot: 0,
                text: 'I pick the lock',
                createdAt: Date.now(),
                threadId: 'main'
            }
        ];
        const warnings = validatePartySplit(gameWithParty(sheets), beatPlan, userBatch);
        expect(warnings.some(w => w.code === 'party_split_solo_with_waiting_allies')).toBe(true);
    });
});

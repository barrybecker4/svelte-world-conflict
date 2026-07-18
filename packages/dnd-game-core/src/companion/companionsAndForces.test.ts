import { describe, expect, it } from 'vitest';
import { parseBookkeepingDiff } from '../bookkeeping/schema';
import { applyBookkeepingDiff } from '../bookkeeping/apply/applyBookkeepingDiff';
import { softValidateBookkeepingDiff } from '../bookkeeping/integrity/softValidateBookkeepingDiff';
import { filterGameRecordForSlot } from '../chat/chatVisibility';
import { ravineGame } from '../__tests__/helpers/gameFixtures';
import { MAIN_PARTY_GROUP_ID, createUnifiedPartyLayout, splitGroup } from '../party/partyLayout';
import { applyPartyRegroup } from '../party/partyRegroup';
import { autoFollowAfterPcMove, rebindTravelersAfterRegroup } from '../party/followTravelers';
import { FORCE_COUNT_KNOWN_FACT } from '../force/constants';
import { publicForceSize } from '../force/forceSizeBand';
import { applyValidatedPlayerMovement } from '../map/applyGameMapUpdate';
import type { PlayerMovementResolutionAccepted } from '../level/resolvePlayerMovement';

describe('companions and forces', () => {
    it('recruits companion with GM sheet and places them with the party', () => {
        const game = ravineGame('ravine-stairs');
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            companionUpdate: {
                recruit: [{ id: 'npc-mira', name: 'Mira', roleHint: 'guide' }]
            }
        });
        expect(diff).not.toBeNull();
        applyBookkeepingDiff(game, diff!, Date.now(), 'main');

        expect(game.dnd.companions?.byId['npc-mira']?.status).toBe('active');
        expect(game.dnd.companions?.byId['npc-mira']?.followGroupId).toBe(MAIN_PARTY_GROUP_ID);
        expect(game.dnd.companionSheets?.['npc-mira']?.name).toBe('Mira');
        expect(game.dnd.explorationMap?.positions['npc-mira']).toBe('ravine-stairs');
    });

    it('dismisses and kills companions', () => {
        const game = ravineGame();
        applyBookkeepingDiff(
            game,
            parseBookkeepingDiff({
                deltas: [],
                events: [],
                companionUpdate: { recruit: [{ id: 'npc-a', name: 'Aldric' }] }
            })!,
            Date.now(),
            'main'
        );
        applyBookkeepingDiff(
            game,
            parseBookkeepingDiff({
                deltas: [],
                events: [],
                companionUpdate: { dismiss: ['npc-a'] }
            })!,
            Date.now(),
            'main'
        );
        expect(game.dnd.companions?.byId['npc-a']?.status).toBe('dismissed');

        applyBookkeepingDiff(
            game,
            parseBookkeepingDiff({
                deltas: [],
                events: [],
                companionUpdate: {
                    recruit: [{ id: 'npc-b', name: 'Borin' }],
                    death: ['npc-b']
                }
            })!,
            Date.now(),
            'main'
        );
        expect(game.dnd.companions?.byId['npc-b']?.status).toBe('dead');
    });

    it('appends companion knownFacts', () => {
        const game = ravineGame();
        applyBookkeepingDiff(
            game,
            parseBookkeepingDiff({
                deltas: [],
                events: [],
                companionUpdate: {
                    recruit: [{ id: 'npc-mira', name: 'Mira' }],
                    revealFacts: [{ id: 'npc-mira', facts: ['former-thief', 'former-thief'] }]
                }
            })!,
            Date.now(),
            'main'
        );
        expect(game.dnd.companions?.byId['npc-mira']?.knownFacts).toEqual(['former-thief']);
    });

    it('creates forces, applies casualties to destroyed, and disbands', () => {
        const game = ravineGame();
        applyBookkeepingDiff(
            game,
            parseBookkeepingDiff({
                deltas: [],
                events: [],
                forceUpdate: {
                    create: [{ id: 'force-militia', label: 'Ravine militia', count: 40, quality: 'militia' }]
                }
            })!,
            Date.now(),
            'main'
        );
        expect(game.dnd.forces?.byId['force-militia']?.count).toBe(40);
        expect(game.dnd.explorationMap?.positions['force-militia']).toBe('ravine-stairs');

        applyBookkeepingDiff(
            game,
            parseBookkeepingDiff({
                deltas: [],
                events: [],
                forceUpdate: { casualties: [{ id: 'force-militia', lost: 40 }] }
            })!,
            Date.now(),
            'main'
        );
        expect(game.dnd.forces?.byId['force-militia']?.status).toBe('destroyed');
        expect(game.dnd.forces?.byId['force-militia']?.count).toBe(0);

        applyBookkeepingDiff(
            game,
            parseBookkeepingDiff({
                deltas: [],
                events: [],
                forceUpdate: {
                    create: [{ id: 'force-2', label: 'Scouts', count: 8 }],
                    disband: ['force-2']
                }
            })!,
            Date.now(),
            'main'
        );
        expect(game.dnd.forces?.byId['force-2']?.status).toBe('disbanded');
    });

    it('auto-follows companions and forces after PC movement', () => {
        const game = ravineGame('ravine-stairs');
        applyBookkeepingDiff(
            game,
            parseBookkeepingDiff({
                deltas: [],
                events: [],
                companionUpdate: { recruit: [{ id: 'npc-mira', name: 'Mira' }] },
                forceUpdate: { create: [{ id: 'force-m', label: 'Militia', count: 20 }] }
            })!,
            Date.now(),
            'main'
        );

        const validated: PlayerMovementResolutionAccepted = {
            status: 'accepted',
            fromRoomId: 'ravine-stairs',
            toRoomId: 'twisted-grove',
            movingSlots: [0],
            mapUpdate: {
                reveal: [{ roomId: 'twisted-grove' }],
                move: [{ slot: '0', locationId: 'twisted-grove' }]
            }
        };
        applyValidatedPlayerMovement(game, validated, [0]);

        expect(game.dnd.explorationMap?.positions['0']).toBe('twisted-grove');
        expect(game.dnd.explorationMap?.positions['npc-mira']).toBe('twisted-grove');
        expect(game.dnd.explorationMap?.positions['force-m']).toBe('twisted-grove');
    });

    it('rebinds travelers after party regroup', () => {
        const game = ravineGame();
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Withers'
        };
        game.players.push({ slotIndex: 1, name: 'Withers', color: '#0f0' });
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        const split = splitGroup(game.dnd.party, 0, [0]);
        game.dnd.party = split;
        const leftGroupId = split.groups.find(g => g.memberSlots.includes(0))!.id;

        game.dnd.companions = {
            byId: {
                'npc-mira': {
                    id: 'npc-mira',
                    name: 'Mira',
                    status: 'active',
                    followGroupId: leftGroupId,
                    knownFacts: []
                }
            }
        };

        applyPartyRegroup(game, Date.now(), 'The party regroups.');
        rebindTravelersAfterRegroup(game);
        expect(game.dnd.companions.byId['npc-mira']!.followGroupId).toBe(MAIN_PARTY_GROUP_ID);
    });

    it('strips companionSheets and hides force count until count-known', () => {
        const game = ravineGame();
        applyBookkeepingDiff(
            game,
            parseBookkeepingDiff({
                deltas: [],
                events: [],
                companionUpdate: { recruit: [{ id: 'npc-mira', name: 'Mira' }] },
                forceUpdate: { create: [{ id: 'force-m', label: 'Militia', count: 40 }] }
            })!,
            Date.now(),
            'main'
        );
        expect(game.dnd.companionSheets?.['npc-mira']).toBeDefined();

        const filtered = filterGameRecordForSlot(game, 0);
        expect(filtered.dnd.companionSheets).toBeUndefined();
        expect(filtered.dnd.companions?.byId['npc-mira']?.name).toBe('Mira');
        expect(filtered.dnd.forces?.byId['force-m']?.count).toBe(0);
        expect(filtered.dnd.forces?.byId['force-m']?.publicSize).toBe(publicForceSize({ count: 40, knownFacts: [] }));

        applyBookkeepingDiff(
            game,
            parseBookkeepingDiff({
                deltas: [],
                events: [],
                forceUpdate: {
                    revealFacts: [{ id: 'force-m', facts: [FORCE_COUNT_KNOWN_FACT] }]
                }
            })!,
            Date.now(),
            'main'
        );
        const revealed = filterGameRecordForSlot(game, 0);
        expect(revealed.dnd.forces?.byId['force-m']?.count).toBe(40);
        expect(revealed.dnd.forces?.byId['force-m']?.publicSize).toBe('40');
    });

    it('soft-warns on companion soft cap and mass recruit', () => {
        const game = ravineGame();
        game.dnd.companions = { byId: {} };
        for (let i = 0; i < 8; i++) {
            game.dnd.companions.byId[`npc-${i}`] = {
                id: `npc-${i}`,
                name: `C${i}`,
                status: 'active',
                followGroupId: MAIN_PARTY_GROUP_ID,
                knownFacts: []
            };
        }
        const warnings = softValidateBookkeepingDiff(
            parseBookkeepingDiff({
                deltas: [],
                events: [],
                companionUpdate: {
                    recruit: [
                        { id: 'npc-x', name: 'X' },
                        { id: 'npc-y', name: 'Y' },
                        { id: 'npc-z', name: 'Z' },
                        { id: 'npc-w', name: 'W' },
                        { id: 'npc-v', name: 'V' }
                    ]
                }
            })!,
            { game, beatPlan: { intent: 'none', actionText: '' } as never }
        );
        expect(warnings.some(w => w.code === 'companion_soft_cap')).toBe(true);
        expect(warnings.some(w => w.code === 'companion_use_force_instead')).toBe(true);
    });

    it('autoFollowAfterPcMove is a no-op without travelers', () => {
        const game = ravineGame('ravine-stairs');
        autoFollowAfterPcMove(game, [0], 'twisted-grove');
        expect(game.dnd.explorationMap?.positions['npc-mira']).toBeUndefined();
    });
});

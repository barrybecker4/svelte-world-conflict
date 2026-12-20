import { describe, it, expect } from 'vitest';
import {
    countActivePlayers,
    countTotalActiveSlots,
    formatSlotDisplayName,
    getSlotInfoFromGame,
    isRematchReservedOpenName
} from './slotUtils';

describe('slotUtils', () => {
    it('shows the seated player name when a Set slot has an empty configured name', () => {
        const game = {
            players: [
                { slotIndex: 0, name: 'HostKim' },
                { slotIndex: 1, name: 'Pat' }
            ],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: '' },
                    { slotIndex: 1, type: 'Set', name: 'Pat' }
                ]
            }
        };

        expect(getSlotInfoFromGame(game, 0).name).toBe('HostKim');
        expect(getSlotInfoFromGame(game, 1).name).toBe('Pat');
    });

    describe('countActivePlayers', () => {
        it('counts only host when 2 human seats and no AI (playtest case)', () => {
            const game = {
                players: [{ slotIndex: 0, name: 'Host' }],
                pendingConfiguration: {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set', name: 'Host' },
                        { slotIndex: 1, type: 'Open', name: 'Player 2' },
                        { slotIndex: 2, type: 'Off', name: 'Off' },
                        { slotIndex: 3, type: 'Off', name: 'Off' }
                    ]
                }
            };

            expect(countActivePlayers(game)).toBe(1);
            expect(countTotalActiveSlots(game)).toBe(2);
        });

        it('counts host + AI when 1 human + 1 AI configured', () => {
            const game = {
                players: [{ slotIndex: 0, name: 'Host' }],
                pendingConfiguration: {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set', name: 'Host' },
                        { slotIndex: 1, type: 'AI', name: 'AI Player' },
                        { slotIndex: 2, type: 'Off', name: 'Off' },
                        { slotIndex: 3, type: 'Off', name: 'Off' }
                    ]
                }
            };

            expect(countActivePlayers(game)).toBe(2);
            expect(countTotalActiveSlots(game)).toBe(2);
        });

        it('counts host + joiner when both have joined', () => {
            const game = {
                players: [
                    { slotIndex: 0, name: 'Host' },
                    { slotIndex: 1, name: 'Joiner' }
                ],
                pendingConfiguration: {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set', name: 'Host' },
                        { slotIndex: 1, type: 'Open', name: 'Player 2' },
                        { slotIndex: 2, type: 'Off', name: 'Off' },
                        { slotIndex: 3, type: 'Off', name: 'Off' }
                    ]
                }
            };

            expect(countActivePlayers(game)).toBe(2);
            expect(countTotalActiveSlots(game)).toBe(2);
        });

        it('counts correctly in 4-player game with 2 humans + 2 AI', () => {
            const game = {
                players: [
                    { slotIndex: 0, name: 'Host' },
                    { slotIndex: 3, name: 'Joiner' }
                ],
                pendingConfiguration: {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set', name: 'Host' },
                        { slotIndex: 1, type: 'AI', name: 'AI 1' },
                        { slotIndex: 2, type: 'AI', name: 'AI 2' },
                        { slotIndex: 3, type: 'Open', name: 'Player 4' }
                    ]
                }
            };

            expect(countActivePlayers(game)).toBe(4);
            expect(countTotalActiveSlots(game)).toBe(4);
        });

        it('counts Human seats used by Code Cracker / Matchwise pending views', () => {
            const game = {
                players: [
                    { slotIndex: 0, name: 'Host' },
                    { slotIndex: 1, name: 'G1' },
                    { slotIndex: 2, name: 'AI (Medium)' }
                ],
                pendingConfiguration: {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set', name: 'Host' },
                        { slotIndex: 1, type: 'Human', name: 'G1' },
                        { slotIndex: 2, type: 'AI', name: 'AI (Medium)' }
                    ]
                }
            };

            expect(countActivePlayers(game)).toBe(3);
            expect(countTotalActiveSlots(game)).toBe(3);
        });
    });
});

describe('formatSlotDisplayName (#287)', () => {
    it('shows typical names in full', () => {
        expect(formatSlotDisplayName('Strategizer')).toBe('Strategizer');
        expect(formatSlotDisplayName('  Commander Shepard ')).toBe('Commander Shepard');
    });

    it('caps very long names with an ellipsis', () => {
        expect(formatSlotDisplayName('A'.repeat(30))).toBe(`${'A'.repeat(20)}…`);
    });

    it('handles missing names', () => {
        expect(formatSlotDisplayName(undefined)).toBe('');
    });
});

describe('getSlotInfoFromGame rematch reserved seats (#480)', () => {
    it('shows reservedFor name on open rematch seats with seat colour', () => {
        const game = {
            players: [{ slotIndex: 0, name: 'Host' }],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Host' },
                    { slotIndex: 1, type: 'Open', reservedFor: 'Alex' }
                ]
            }
        };
        const info = getSlotInfoFromGame(game, 1, {
            getPlayerColor: (i: number) => `#c${i}`
        });
        expect(info).toMatchObject({
            type: 'open',
            name: '',
            reservedFor: 'Alex',
            canJoin: true,
            color: '#c1'
        });
    });

    it('leaves an unreserved open seat unnamed', () => {
        const game = {
            players: [{ slotIndex: 0, name: 'Host' }],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Host' },
                    { slotIndex: 1, type: 'Open' }
                ]
            }
        };
        expect(getSlotInfoFromGame(game, 1)).toMatchObject({ type: 'open', name: '', canJoin: true });
    });
});

describe('isRematchReservedOpenName', () => {
    it('treats rematch reserved player names as still deciding', () => {
        expect(isRematchReservedOpenName('Alex')).toBe(true);
        expect(isRematchReservedOpenName('  Pat  ')).toBe(true);
    });

    it('does not treat open-seat status labels as rematch reservations', () => {
        expect(isRematchReservedOpenName('Join')).toBe(false);
        expect(isRematchReservedOpenName('Empty')).toBe(false);
        expect(isRematchReservedOpenName('Claim seat')).toBe(false);
        expect(isRematchReservedOpenName('Waiting')).toBe(false);
        expect(isRematchReservedOpenName('')).toBe(false);
        expect(isRematchReservedOpenName(undefined)).toBe(false);
    });
});

import { describe, expect, it } from 'vitest';
import type { ChatMessage, Player } from '../../types';
import {
    chatAuthorLabel,
    chatAuthorSuffix,
    chatKindLabel,
    displayMessageText,
    playerNameForSlot,
    visibleChatMessages
} from './chatPanelDisplay';

const players: Player[] = [
    { slotIndex: 0, name: 'Aldric', color: '#fbbf24' },
    { slotIndex: 1, name: '  ', color: '#10b981' }
];

function msg(overrides: Partial<ChatMessage>): ChatMessage {
    return {
        id: 'm',
        t: 0,
        authorSlot: 0,
        kind: 'speech',
        text: '',
        ...overrides
    } as ChatMessage;
}

describe('chatKindLabel', () => {
    it('relabels ooc to "OOC Ask"', () => {
        expect(chatKindLabel('ooc')).toBe('OOC Ask');
    });

    it('labels WWIK messages with skill', () => {
        expect(
            chatKindLabel('ooc', {
                oocIntent: { type: 'wwik', skill: 'History' }
            } as ChatMessage)
        ).toBe('WWIK · History');
    });

    it('leaves other kinds as-is', () => {
        expect(chatKindLabel('speech')).toBe('speech');
        expect(chatKindLabel('action')).toBe('action');
        expect(chatKindLabel('system')).toBe('system');
    });
});

describe('playerNameForSlot', () => {
    it('returns the trimmed name when present', () => {
        expect(playerNameForSlot(0, players)).toBe('Aldric');
    });

    it('falls back to "Player N" when name is blank', () => {
        expect(playerNameForSlot(1, players)).toBe('Player 1');
    });

    it('falls back when slot is not in players', () => {
        expect(playerNameForSlot(7, players)).toBe('Player 7');
    });
});

describe('chatAuthorLabel', () => {
    it('returns Game Master for DM messages', () => {
        expect(chatAuthorLabel(msg({ authorSlot: 'DM' }), players)).toBe('Game Master');
    });

    it('returns the player name for player messages', () => {
        expect(chatAuthorLabel(msg({ authorSlot: 0 }), players)).toBe('Aldric');
    });
});

describe('chatAuthorSuffix', () => {
    it('returns null for player speech', () => {
        expect(chatAuthorSuffix(msg({ authorSlot: 0, kind: 'speech' }), '')).toBeNull();
    });

    it('returns the kind label for player actions', () => {
        expect(chatAuthorSuffix(msg({ authorSlot: 0, kind: 'action' }), '')).toBe('action');
    });

    it('returns "OOC Ask" for player ooc', () => {
        expect(chatAuthorSuffix(msg({ authorSlot: 0, kind: 'ooc' }), '')).toBe('OOC Ask');
    });

    it('returns WWIK suffix for knowledge check messages', () => {
        expect(
            chatAuthorSuffix(
                msg({
                    authorSlot: 0,
                    kind: 'ooc',
                    oocIntent: { type: 'wwik', skill: 'Religion' }
                }),
                ''
            )
        ).toBe('WWIK · Religion');
    });

    it('returns null for DM speech', () => {
        expect(chatAuthorSuffix(msg({ authorSlot: 'DM', kind: 'speech' }), 'foo')).toBeNull();
    });

    it('uses the message model for DM system messages when set', () => {
        const label = chatAuthorSuffix(
            msg({ authorSlot: 'DM', kind: 'system', model: '@cf/meta/llama-3.1-8b-instruct-fast' }),
            ''
        );
        expect(label).toBe('llama-3.1-8b-instruct-fast');
    });

    it('falls back to the fallback DM model for system messages', () => {
        const label = chatAuthorSuffix(
            msg({ authorSlot: 'DM', kind: 'system' }),
            '@cf/meta/llama-3.3-70b-instruct-fp8-fast'
        );
        expect(label).toBe('llama-3.3-70b-instruct-fp8-fast');
    });

    it('returns null for DM system messages with no model anywhere', () => {
        expect(chatAuthorSuffix(msg({ authorSlot: 'DM', kind: 'system' }), '')).toBeNull();
    });

    it('returns the kind label for DM non-speech messages', () => {
        expect(chatAuthorSuffix(msg({ authorSlot: 'DM', kind: 'action' }), '')).toBe('action');
    });
});

describe('displayMessageText', () => {
    it('strips DM image tags from DM messages', () => {
        const text = 'A hush falls.\n<IMAGE>foggy bridge</IMAGE>\nThe wind picks up.';
        const out = displayMessageText(msg({ authorSlot: 'DM', text }));
        expect(out).not.toContain('<IMAGE>');
        expect(out).toContain('A hush falls.');
        expect(out).toContain('The wind picks up.');
    });

    it('strips combat status blocks from DM messages', () => {
        const text = `The kobold staggers.\n\nCombat Status:\nDruidica: HP 8/10`;
        const out = displayMessageText(msg({ authorSlot: 'DM', text }));
        expect(out).toBe('The kobold staggers.');
    });

    it('strips leaked scene-prompt descriptor lines from DM messages', () => {
        const text = `pc-0 (Baritha): Female human bard adventurer in iconic bard gear for a human; fixed face, skin tone, hair, body type, and full-body outfit as in the character sheet portrait; never change clothing or silhouette between scenes.
pc-1 (Ba): Female human cleric adventurer in iconic cleric gear for a human; fixed face, skin tone, hair, body type, and full-body outfit as in the character sheet portrait; never change clothing or silhouette between scenes.

Baritha strikes at the creature and forces it back a step.`;
        const out = displayMessageText(msg({ authorSlot: 'DM', text }));
        expect(out).toBe('Baritha strikes at the creature and forces it back a step.');
    });

    it('leaves player text unchanged', () => {
        const text = 'I check the door for traps. <IMAGE>not stripped</IMAGE>';
        expect(displayMessageText(msg({ authorSlot: 0, text }))).toBe(text);
    });
});

describe('visibleChatMessages', () => {
    it('keeps DM messages with non-empty display text', () => {
        const m = msg({ authorSlot: 'DM', text: 'You hear footsteps.' });
        expect(visibleChatMessages([m])).toEqual([m]);
    });

    it('drops DM messages that become empty after stripping image tags', () => {
        const m = msg({ authorSlot: 'DM', text: '<IMAGE>only image tag</IMAGE>' });
        expect(visibleChatMessages([m])).toEqual([]);
    });

    it('always keeps player messages', () => {
        const empty = msg({ authorSlot: 0, text: '' });
        expect(visibleChatMessages([empty])).toEqual([empty]);
    });
});

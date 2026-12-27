import { describe, expect, it } from 'vitest';
import { askHeadline } from './askHeadline';

function read(soleTargetName: string | null, handCount: number, reply: string): string {
    const { before, after } = askHeadline(soleTargetName, handCount);
    return `${before}${reply}${after}`;
}

describe('askHeadline', () => {
    it('names the other player when only one can be asked', () => {
        expect(read('Sam', 3, 'Yes')).toBe('Pick one Sam would say Yes to.');
        expect(read('Sam', 1, 'No')).toBe('Would Sam say No to this?');
    });

    it('stays open when there are several players to ask', () => {
        expect(read(null, 4, 'Yes')).toBe('Which one could get you a Yes?');
        expect(read(null, 1, 'Depends')).toBe('Who would say Depends to this?');
    });
});

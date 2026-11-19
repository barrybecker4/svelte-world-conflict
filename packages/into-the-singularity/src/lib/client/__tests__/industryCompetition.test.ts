import { describe, expect, it } from 'vitest';
import { getIndustryPeers } from '../industryCompetition';
import type { Company, GameState } from '#lib/game/types.js';

function company(id: string, status: Company['status'], industry = 'energy'): Company {
    return { id, status, industry, name: id } as Company;
}

describe('industryCompetition', () => {
    it('returns only active peers in the same industry', () => {
        const me = company('me', 'active', 'energy');
        const state = {
            companies: new Map<string, Company>([
                ['me', me],
                ['activePeer', company('activePeer', 'active', 'energy')],
                ['acquiredPeer', company('acquiredPeer', 'acquired', 'energy')],
                ['bankruptPeer', company('bankruptPeer', 'bankrupt', 'energy')],
                ['otherIndustry', company('otherIndustry', 'active', 'ai_ml')]
            ])
        } as GameState;

        const peers = getIndustryPeers(state, me);
        expect(peers.map(c => c.id)).toEqual(['me', 'activePeer']);
    });
});

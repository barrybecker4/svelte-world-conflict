import type { Company, GameRecord } from '#lib/game/types.js';
import { declareCompanyBankrupt } from './shared';

export function handleDeclareBankruptcy(company: Company, game: GameRecord): string | null {
    if (company.status === 'bankrupt') return null;
    declareCompanyBankrupt(company, game, {
        type: 'player_action',
        description: 'You declared bankruptcy and quit playing. You may continue watching the game as a spectator.',
        details: { actionType: 'declare_bankruptcy' }
    });
    return null;
}

export function handleBootVote(game: GameRecord, company: Company, playerId: string): string | null {
    const macro = game.gameState!.macro;
    if (company.status !== 'active') return 'Only active players can vote to boot';
    const awayPlayerId = macro?.awayPlayerId;
    if (!awayPlayerId) return 'No player is currently away to boot';
    if (awayPlayerId === playerId) return 'You cannot vote to boot yourself';
    if (!macro.bootVotes) macro.bootVotes = new Set<string>();
    macro.bootVotes.add(playerId);

    const votersCount = game.players.filter(p => !p.isAI).length - 1;
    const majority = Math.ceil(votersCount / 2);
    if (macro.bootVotes.size < majority) return null;

    const awayCompany = Array.from(game.gameState!.companies!.values()).find(c => c.founderId === awayPlayerId);
    if (awayCompany && awayCompany.status === 'active') {
        declareCompanyBankrupt(awayCompany, game, {
            type: 'player_action',
            description: 'You were voted out by other players after leaving the game.',
            details: { actionType: 'boot_vote', playerName: macro.awayPlayerName ?? 'Unknown' }
        });
    }
    macro.awayPlayerId = null;
    macro.awayPlayerName = null;
    macro.awaySince = undefined;
    macro.bootVotes = new Set<string>();
    return null;
}

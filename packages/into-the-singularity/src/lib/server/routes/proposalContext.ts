import {
    findCompanyIdByFounderId,
    resolveCompaniesMap,
    resolvePlayersList
} from '$lib/game/proposals/proposalUtils';
import type { Company, GameRecord, PlayerRecord } from '$lib/game/types';

interface ResolvedCreateProposalContext {
    companies: Map<string, Company>;
    fromCompanyId: string;
    toCompanyId: string;
    toPlayer: PlayerRecord;
    toCompany: Company;
}

export function resolveCreateProposalContext(
    game: GameRecord,
    playerId: string,
    toPlayerId: string,
    requestFromCompanyId?: string
): ResolvedCreateProposalContext | null {
    if (!game.gameState) return null;
    const companies = resolveCompaniesMap(game.gameState);
    const players = resolvePlayersList(game, companies);
    const fromPlayer = findSenderPlayer(companies, players, playerId, requestFromCompanyId);
    const toPlayer = findTargetPlayer(players, toPlayerId, companies);
    if (!fromPlayer || !toPlayer) return null;
    const fromCompanyId = fromPlayer.companyId ?? findCompanyIdByFounderId(companies, fromPlayer.playerId);
    const toCompanyId = toPlayer.companyId ?? findCompanyIdByFounderId(companies, toPlayer.playerId);
    if (!fromCompanyId || !toCompanyId) return null;
    const toCompany = companies.get(toCompanyId);
    if (!toCompany) return null;
    return { companies, fromCompanyId, toCompanyId, toPlayer, toCompany };
}

function findSenderPlayer(
    companies: Map<string, Company>,
    players: PlayerRecord[],
    playerId: string,
    requestFromCompanyId?: string
): PlayerRecord | null {
    let fromPlayer = players.find(player => player.playerId === playerId) ?? null;
    if (!fromPlayer && (requestFromCompanyId || companies.has(playerId))) {
        const key = requestFromCompanyId ?? playerId;
        const senderCompany = companies.get(key);
        if (senderCompany) fromPlayer = players.find(player => player.playerId === senderCompany.founderId) ?? null;
    }
    return fromPlayer;
}

function findTargetPlayer(
    players: PlayerRecord[],
    toPlayerId: string,
    companies: Map<string, Company>
): PlayerRecord | null {
    let toPlayer = players.find(player => player.playerId === toPlayerId) ?? null;
    if (!toPlayer) {
        const targetCompany = companies.get(toPlayerId);
        if (targetCompany) toPlayer = players.find(player => player.playerId === targetCompany.founderId) ?? null;
    }
    return toPlayer;
}

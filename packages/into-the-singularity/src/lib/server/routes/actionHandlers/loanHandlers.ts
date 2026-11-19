import type { Company, GameRecord } from '#lib/game/types.js';
import { originateLoan, payoffLoanById } from '#lib/game/market/companyLoanLifecycle.js';
import { refreshCompanyNetWorth } from './shared';

export function handleLoanOriginate(game: GameRecord, company: Company, data: unknown): string | null {
    const state = game.gameState!;
    const payload = data as { principal?: number; termYears?: number };
    const principal = payload?.principal;
    const termYears = payload?.termYears;
    const err = originateLoan(company, state.macro, principal ?? 0, termYears ?? 0);
    if (err) return err;
    refreshCompanyNetWorth(game, company);
    return null;
}

export function handleLoanPayoff(game: GameRecord, company: Company, data: unknown): string | null {
    const payload = data as { loanId?: string };
    const loanId = payload?.loanId;
    if (typeof loanId !== 'string' || !loanId.trim()) return 'Invalid loan id';
    const err = payoffLoanById(company, loanId);
    if (err) return err;
    refreshCompanyNetWorth(game, company);
    return null;
}

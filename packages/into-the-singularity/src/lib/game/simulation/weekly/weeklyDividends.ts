/**
 * Weekly dividend payout: computes weekly net income, decrements payer cash by
 * `dividendRate %`, distributes proportionally to current shareholders (founder +
 * external stakes from `stake_purchase` deals), and emits a `dividend_paid`
 * event log entry.
 *
 * Conservation guarantees (validated by the dividend integration tests):
 *   - The amount logged equals the company-cash delta applied to the payer.
 *   - The sum of credits to all recipients equals the payout exactly.
 *   - Founder portion is re-credited to the payer (no separate personal cash
 *     bucket exists in this game), so the payer's net cash delta equals the
 *     external-recipient total only.
 */

import { v4 as uuidv4 } from 'uuid';
import type { Company, GameState } from '#lib/game/types.js';
import { appendEvent } from '#lib/game/utils/eventLogUtils.js';
import { computeDividendHolders, distributeDividend, type DividendDistribution } from '#lib/game/company/dividends.js';
import { computeWeeklyNetIncome } from '#lib/game/company/dividendRules.js';
import { roundMoney } from '#lib/game/utils/moneyRounding.js';

export { computeWeeklyNetIncome };

/** Per dividend dollar paid to a human recipient: bps added to political stability (capped at 1.0). */
const POLITICAL_STABILITY_BPS_PER_HUMAN_DIVIDEND_DOLLAR = 1e-12;
const POLITICAL_STABILITY_MAX = 1.0;

interface DividendPayoutSummary {
    payerCompanyId: string;
    payerCompanyName: string;
    rate: number;
    weeklyNetIncome: number;
    payout: number;
    recipients: Array<{
        recipientId: string;
        recipientName?: string;
        amount: number;
        kind: DividendDistribution['kind'];
        isHuman: boolean;
    }>;
}

/**
 * Run dividend payout for one company. No-op when:
 *   - rate is 0 or undefined
 *   - weekly net income is non-positive
 *   - the company is not active
 *   - the computed payout rounds to zero
 *
 * Returns a payout summary for tests/diagnostics, or null when no payout occurred.
 */
export function processDividendPayout(company: Company, state: GameState): DividendPayoutSummary | null {
    if (company.status !== 'active') return null;
    const rate = company.dividendRate ?? 0;
    if (!Number.isFinite(rate) || rate <= 0) return null;

    const weeklyNetIncome = computeWeeklyNetIncome(company);
    if (weeklyNetIncome <= 0) return null;

    const payout = roundMoney(weeklyNetIncome * (rate / 100));
    if (payout <= 0) return null;
    if ((company.cash ?? 0) < payout) return null;

    const holders = computeDividendHolders(company, state.companies.values());
    if (holders.length === 0) return null;

    const distributions = distributeDividend(payout, holders);
    if (distributions.length === 0) return null;

    company.cash -= payout;

    let humanDividendDollars = 0;
    const recipients: DividendPayoutSummary['recipients'] = [];
    for (const dist of distributions) {
        const recipient = state.companies.get(dist.recipientId);
        if (!recipient) {
            company.cash += dist.amount;
            continue;
        }
        recipient.cash = (recipient.cash ?? 0) + dist.amount;
        if (dist.isHuman) humanDividendDollars += dist.amount;
        recipients.push({
            recipientId: dist.recipientId,
            recipientName: recipient.name,
            amount: dist.amount,
            kind: dist.kind,
            isHuman: dist.isHuman
        });
    }

    if (humanDividendDollars > 0 && state.macro) {
        const bump = humanDividendDollars * POLITICAL_STABILITY_BPS_PER_HUMAN_DIVIDEND_DOLLAR;
        state.macro.politicalStability = Math.min(
            POLITICAL_STABILITY_MAX,
            (state.macro.politicalStability ?? 0) + bump
        );
    }

    const summary: DividendPayoutSummary = {
        payerCompanyId: company.id,
        payerCompanyName: company.name,
        rate,
        weeklyNetIncome,
        payout,
        recipients
    };

    appendEvent(state, {
        id: uuidv4(),
        type: 'dividend_paid',
        timestamp: new Date(state.currentDate),
        title: `${company.name} paid a dividend`,
        description: `Distributed $${payout.toLocaleString()} at ${rate.toFixed(1)}% of weekly net income to ${recipients.length} shareholder(s).`,
        companyId: company.id,
        companyName: company.name,
        data: {
            rate,
            payout,
            weeklyNetIncome,
            recipients: recipients.map(r => ({
                id: r.recipientId,
                name: r.recipientName,
                amount: r.amount,
                kind: r.kind,
                isHuman: r.isHuman
            }))
        }
    });

    return summary;
}

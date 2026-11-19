import type { GameEvent, GameRecord } from '#lib/game/types.js';

export interface WhatIfEventContext {
    eventLog: readonly GameEvent[];
    endReason?: GameRecord['endReason'];
    extinctionReached?: boolean;
    /** Deterministic pick among template variants (e.g. gameId). */
    variantSalt?: string;
}

function simpleHash(s: string): number {
    let h = 0;
    for (let i = 0; i < s.length; i++) {
        h = (h * 31 + s.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
}

/** Exported for macro/milestone template variety in buildMacroWhatIfOneLiner. */
export function deterministicPickVariant(lines: readonly string[], salt: string, key: string): string {
    if (lines.length === 1) return lines[0];
    const i = simpleHash(`${salt}:${key}`) % lines.length;
    return lines[i];
}

function getEventIds(log: readonly GameEvent[]): string[] {
    const ids: string[] = [];
    for (const e of log) {
        if (e.type !== 'black_swan' && e.type !== 'world_event') continue;
        const id = (e.data as { eventId?: string } | undefined)?.eventId;
        if (typeof id === 'string' && id.length > 0) ids.push(id);
    }
    return ids;
}

function anyIdMatches(ids: readonly string[], predicate: (id: string) => boolean): boolean {
    return ids.some(predicate);
}

function truncateWords(s: string, maxLen: number): string {
    const t = s.trim();
    if (t.length <= maxLen) return t;
    const slice = t.slice(0, maxLen - 1);
    const lastSpace = slice.lastIndexOf(' ');
    const base = lastSpace > 20 ? slice.slice(0, lastSpace) : slice;
    return `${base}…`;
}

/**
 * When the log supports it, returns a richer counterfactual tied to real events; otherwise null.
 */
export function tryWhatIfFromEventLog(ctx: WhatIfEventContext): string | null {
    const log = ctx.eventLog ?? [];
    const salt = ctx.variantSalt ?? '';
    const ids = getEventIds(log);
    const idSet = new Set(ids);

    if (ctx.extinctionReached || ctx.endReason === 'humanity_wipeout') {
        return deterministicPickVariant(
            [
                'If that cascade had been interrupted one link earlier, the timeline where anyone still had a balance sheet might still exist.',
                'A slightly different crisis ordering could have left room for de-escalation before the point of no return.'
            ],
            salt,
            'extinction'
        );
    }

    if (idSet.has('genocide_unwanted_demographics')) {
        return deterministicPickVariant(
            [
                'If the purge had stopped at prison instead of industrial slaughter, millions might still be in the denominator—and markets would price a different moral hazard.',
                'One less cascade link before extermination became policy, and capital might have fled soon enough to starve the machine instead of feeding it.'
            ],
            salt,
            'genocide'
        );
    }

    if (idSet.has('china_leads_asi_race')) {
        return deterministicPickVariant(
            [
                'If the West had traded fewer capability caps for speed, the ASI center of gravity might still sit under your jurisdiction instead of a rival’s.',
                'A thinner stack of safety pauses could have kept frontier training domestic—same risks, different zip code for who owns the weights.'
            ],
            salt,
            'china_asi'
        );
    }

    if (
        idSet.has('cbdc_social_credit_mesh') ||
        idSet.has('cbdc_expiring_wallets') ||
        idSet.has('cbdc_merchant_category_locks')
    ) {
        return deterministicPickVariant(
            [
                'If programmable money had never merged with identity, dissent might still be expensive in speech instead of in settlement failure.',
                'A parallel neutral rail gaining ground earlier could have kept savings from becoming a permissioned API.'
            ],
            salt,
            'cbdc_dystopia'
        );
    }

    if (idSet.has('lost_generation_dark_age')) {
        return deterministicPickVariant(
            [
                'If collapse had been shorter—or fabs had been distributed—rediscovering fire might not have been the growth strategy.',
                'One more intact generation of engineers could have skipped the scavenger century entirely.'
            ],
            salt,
            'dark_age'
        );
    }

    if (anyIdMatches(ids, id => id.includes('nuclear'))) {
        return deterministicPickVariant(
            [
                'Without that nuclear shock entering the chain, deterrence and supply lines might have held long enough to buy different policy choices.',
                'If escalation had paused at a lower rung, investors might have priced a recoverable world instead of a terminal one.'
            ],
            salt,
            'nuclear'
        );
    }

    if (anyIdMatches(ids, id => id.includes('pandemic') || id.includes('plague'))) {
        return deterministicPickVariant(
            [
                'A milder pathogen season could have spared labor markets the scarring that made later shocks feel inevitable.',
                'If containment had stuck the first time, mobility and sentiment might not have swung as violently through the mid-game.'
            ],
            salt,
            'pandemic'
        );
    }

    if (anyIdMatches(ids, id => id.includes('war') || id === 'major_war')) {
        return deterministicPickVariant(
            [
                'Had great-power conflict stayed cold, commodity corridors and risk premia might have followed a gentler arc.',
                'A shorter war window could have left more fiscal headroom for the tech race that actually decided the outcome.'
            ],
            salt,
            'war'
        );
    }

    if (
        anyIdMatches(
            ids,
            id => id.includes('bitcoin_standard') || id.includes('hyperbitcoin') || id === 'btc_quantum_proof'
        )
    ) {
        return deterministicPickVariant(
            [
                'If the Bitcoin-standard clock had never started—or had stalled mid-glide—numeraire chaos might have favored different balance sheets at the close.',
                'A shorter crisis runway versus a decade-long handoff would have rewired who ate the conversion penalty and who front-ran the rails.'
            ],
            salt,
            'btc_regime'
        );
    }

    if (anyIdMatches(ids, id => id.includes('alien'))) {
        return deterministicPickVariant(
            [
                'Without that contact shock, public risk appetite—and R&D priorities—might have tracked a far more mundane trajectory.',
                'If the signal had stayed ambiguous, capital might have stayed longer in terrestrial bets you actually controlled.'
            ],
            salt,
            'alien'
        );
    }

    if (anyIdMatches(ids, id => id.includes('climate') || id.includes('carbon'))) {
        return deterministicPickVariant(
            [
                'A softer climate tipping path could have redirected trillions from adaptation scrambles into longer-horizon tech bets.',
                'If emissions policy had bitten earlier, the late-game might have been less about crisis firefighting and more about compounding.'
            ],
            salt,
            'climate'
        );
    }

    if (anyIdMatches(ids, id => id.includes('flash_crash') || id.includes('bank_run') || id.includes('credit'))) {
        return deterministicPickVariant(
            [
                'One fewer liquidity seizure might have kept credit lines open long enough for a different company to survive the squeeze.',
                'If funding markets had cleared faster, the bankruptcy column could have been shorter and the podium reshuffled.'
            ],
            salt,
            'financial'
        );
    }

    const bankruptcies = log.filter(e => e.type === 'company_bankrupt');
    if (bankruptcies.length >= 3) {
        return deterministicPickVariant(
            [
                `With ${bankruptcies.length} insolvencies on the record, a slightly kinder credit cycle might have rewritten who was still standing.`,
                'If one or two failures had been soft landings instead, the net-worth ladder at the end could have looked unrecognizable.'
            ],
            salt,
            'bankrupt_many'
        );
    }
    if (bankruptcies.length === 1) {
        const name = bankruptcies[0].companyName?.trim();
        if (name) {
            return deterministicPickVariant(
                [
                    `If ${name} had dodged that failure window, their cap table—and yours—might have told a different story.`,
                    `A bridge round in time for ${name} could have kept another player in contention when the endgame tightened.`
                ],
                salt,
                'bankrupt_one'
            );
        }
    }

    const policies = log.filter(e => e.type === 'policy_resolved');
    if (policies.length >= 4) {
        return deterministicPickVariant(
            [
                `After ${policies.length} binding policy rolls, a quieter regulatory season might have let balance sheets heal before the finale.`,
                'Fewer high-stakes votes could have left macro less whipsawed—and given operators more room to maneuver.'
            ],
            salt,
            'policy_many'
        );
    }
    if (policies.length >= 1) {
        const last = policies[policies.length - 1];
        const q = (last.data as { questionText?: string } | undefined)?.questionText;
        const outcome = (last.data as { outcome?: string } | undefined)?.outcome;
        if (typeof q === 'string' && q.trim().length > 0) {
            const shortQ = truncateWords(q, 72);
            const outcomeBit = outcome === 'yes' || outcome === 'no' ? ` (${outcome.toUpperCase()})` : '';
            return deterministicPickVariant(
                [
                    `If the vote had gone the other way on “${shortQ}”${outcomeBit}, the macro glide path might have bent much earlier.`,
                    `A different outcome on “${shortQ}”${outcomeBit} could have shifted incentives before the milestones that actually locked in.`
                ],
                salt,
                `policy_last:${last.id}`
            );
        }
    }

    const uniqueShocks = idSet.size;
    if (uniqueShocks >= 5) {
        return deterministicPickVariant(
            [
                'That many distinct shocks in one run is already an alternate history; remove a few tails and the winner’s path stops looking inevitable.',
                'In a thinner tail-risk draw, the same strategies might have looked brilliant—or reckless—with equal ease.'
            ],
            salt,
            'many_shocks'
        );
    }

    if (uniqueShocks >= 2) {
        const sample = [...idSet].sort().slice(0, 2).join(', ');
        return deterministicPickVariant(
            [
                `Events like ${sample} framed the risk budget; swap them out and the “obvious” playbooks might never have materialized.`,
                'The draw order of those crises mattered as much as fundamentals—different timing, different survivors.'
            ],
            salt,
            'shock_pair'
        );
    }

    return null;
}

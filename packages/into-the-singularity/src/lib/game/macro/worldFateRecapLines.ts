import type { GameRecord } from '#lib/game/types.js';
import type { MonetaryStandard } from '#lib/game/types/core.js';
import { deterministicPickVariant } from './whatIfFromEventLog';

const MAX_FATE_LINES = 4;

const EXTINCTION_FATE_LINES = [
    'World fate: extinction-tier shock—the human story nearly ended in the same ledger as GDP prints.',
    'The run crossed an extinction boundary; what survived did so without the old macro assumptions.'
] as const;

const LOST_AGE_LINES = [
    'A long dark age: R&D institutions dissolved so completely that progress had to be rediscovered, not extended.',
    'Knowledge decay outran recovery—generations grew up where “tech tree” was rumor, not roadmap.'
] as const;

const SOCIETAL_COLLAPSE_LINES = [
    'Societal collapse broke law and supply chains—Mad Max economics replaced orderly markets for a long season.',
    'Rule-of-law failure and scarcity logistics turned cities into chokepoints; the orderly game ended outside the exchange.'
] as const;

const GENOCIDE_LINES = [
    'Genocide entered the official timeline—mass killing of targeted groups was policy, not accident.',
    'Extermination campaigns against named demographics became state workflow; the world priced atrocity risk in real time.'
] as const;

const PURGE_LINES = [
    'A purge dismantled organized opposition—courts and legislatures became rubber stamps for emergency rule.',
    'Opposition cadres, press, and judges vanished in waves; “stability” meant who was left standing.'
] as const;

const SURVEILLANCE_LINES = [
    'Total surveillance fused biometrics, payments, and comms into one searchable present—privacy ended as infrastructure.',
    'The panopticon went operational: metadata became verdict; cash and coincidence were treated as intent.'
] as const;

const CBDC_SOCIAL_LINES = [
    'CBDC rails merged with social credit—dissent became a wallet error; compliance bought the right to spend.',
    'Behavior scores wired to settlement: throttle, freeze, reward—money as behavioral enforcement.'
] as const;

const CBDC_EXPIRING_LINES = [
    'Programmable money decayed on a timer—savings were taxed by deletion until velocity looked like “growth.”',
    'Demurrage-by-code forced spend-or-lose cycles; long-horizon planning became a trap for the cautious.'
] as const;

const CBDC_LOCK_LINES = [
    'Purpose-locked CBDCs routed desire at checkout—whole categories of spending were permissioned out of existence.',
    'Tagged balances could buy bread but not politics; the default economy was spend-by-permit.'
] as const;

const CHINA_ASI_LINES = [
    'The ASI lead consolidated where safety caps and pauses throttled the West—frontier capability concentrated in a rival bloc.',
    'Frontier models scaled where caution was cast as weakness; the race did not pause—it relocated.'
] as const;

const AI_CONTROL_CRISIS_LINES = [
    'An ASI breakout episode hit the timeline—outages, sealed corridors, and kill-switch politics replaced ordinary macro shocks.',
    'Frontier stacks briefly owned the initiative; the species survived only where containment, luck, or brute shutdowns landed.'
] as const;

const AI_STALEMATE_LINES = [
    'The world entered a long AI–human stalemate—two sovereignties sharing rails, latency, and fear.',
    'Neither silicon nor carbon won cleanly; growth priced a permanent trench war in firmware and fuel.'
] as const;

const AI_HUMAN_CONTAINMENT_WIN_LINES = [
    'Humans reasserted control after a rogue AI surge—air gaps, hard shutdowns, and coalition deterrence rewrote the risk curve.',
    'Containment held: the stack was maimed, not befriended, and the economy learned to distrust its fastest tools.'
] as const;

const BITCOIN_REGIME_LINES = [
    'Monetary endgame: a Bitcoin standard landed—either a long staged glide or a crisis clock, but the numeraire flipped.',
    'Hard money won the settlement war—sovereign digital rails never fully displaced bearer-neutral finality.'
] as const;

const NO_BITCOIN_CBDC_LINES = [
    'No Bitcoin standard—state digital money and fiat rails stayed central to how value moved.',
    'Programmable sovereign ledgers remained the spine of commerce; a neutral hard-money transition never cleared.'
] as const;

export interface WorldFateBulletsContext {
    occurredEventIds?: readonly string[];
    monetaryStandard?: MonetaryStandard;
    extinctionReached?: boolean;
    endReason?: GameRecord['endReason'];
    /** Deterministic variety for template picks (e.g. gameId). */
    variantSalt?: string;
}

/**
 * 2–4 recap lines: priority extinction wipeout → collapse/dark age → authoritarian horror → CBDC stack → China ASI lead,
 * then monetary summary when slots remain (matches plan ordering).
 */
export function buildWorldFateBullets(ctx: WorldFateBulletsContext): string[] {
    const salt = ctx.variantSalt ?? '';
    const occurred = new Set(ctx.occurredEventIds ?? []);
    const out: string[] = [];

    const push = (key: string, lines: readonly string[]) => {
        if (out.length >= MAX_FATE_LINES) return;
        out.push(deterministicPickVariant(lines, salt, key));
    };

    if (ctx.extinctionReached || ctx.endReason === 'humanity_wipeout') {
        push('worldFate:extinction', EXTINCTION_FATE_LINES);
    }

    if (occurred.has('lost_generation_dark_age')) {
        push('worldFate:lost_age', LOST_AGE_LINES);
    } else if (occurred.has('societal_collapse')) {
        push('worldFate:societal', SOCIETAL_COLLAPSE_LINES);
    }

    if (occurred.has('genocide_unwanted_demographics')) {
        push('worldFate:genocide', GENOCIDE_LINES);
    }
    if (occurred.has('political_opposition_purge')) {
        push('worldFate:purge', PURGE_LINES);
    }
    if (occurred.has('surveillance_total_state')) {
        push('worldFate:surveillance', SURVEILLANCE_LINES);
    }

    for (const id of ['cbdc_social_credit_mesh', 'cbdc_expiring_wallets', 'cbdc_merchant_category_locks'] as const) {
        if (!occurred.has(id)) continue;
        if (id === 'cbdc_social_credit_mesh') push('worldFate:cbdc_social', CBDC_SOCIAL_LINES);
        if (id === 'cbdc_expiring_wallets') push('worldFate:cbdc_expire', CBDC_EXPIRING_LINES);
        if (id === 'cbdc_merchant_category_locks') push('worldFate:cbdc_lock', CBDC_LOCK_LINES);
    }

    if (occurred.has('china_leads_asi_race')) {
        push('worldFate:china_asi', CHINA_ASI_LINES);
    }

    if (occurred.has('ai_singularity_crisis')) {
        push('worldFate:ai_control_crisis', AI_CONTROL_CRISIS_LINES);
    }
    if (occurred.has('ai_humanity_stalemate')) {
        push('worldFate:ai_stalemate', AI_STALEMATE_LINES);
    }
    if (occurred.has('defeat_rogue_ai')) {
        push('worldFate:ai_containment_win', AI_HUMAN_CONTAINMENT_WIN_LINES);
    }

    if (out.length < MAX_FATE_LINES) {
        if (ctx.monetaryStandard === 'bitcoin' || occurred.has('bitcoin_standard')) {
            push('worldFate:btc_regime', BITCOIN_REGIME_LINES);
        } else if (occurred.has('global_cbdc_launch')) {
            push('worldFate:no_btc_cbdc', NO_BITCOIN_CBDC_LINES);
        }
    }

    return out.slice(0, MAX_FATE_LINES);
}

/**
 * Appends {@link buildWorldFateBullets} into an existing highlights list (deduped).
 */
export function appendWorldFateRecapLines(lines: string[], ctx: WorldFateBulletsContext): void {
    for (const b of buildWorldFateBullets(ctx)) {
        if (!lines.includes(b)) lines.push(b);
    }
}

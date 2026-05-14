import type { MacroState } from '../types';
import { getResolvedPolicyOutcome } from '../policy/policyOutcomeLedger';

export const BTC_POLICY_PUBLIC_OBLIGATIONS_BTC = 'btc_public_obligations_btc';
export const BTC_POLICY_PUBLIC_SECTOR_HOLDINGS = 'btc_public_sector_holdings';
export const BTC_POLICY_SELF_CUSTODY_TAX_REGIME = 'btc_self_custody_tax_regime';
export const BTC_POLICY_UBI_BTC_LEVY = 'ubi_btc_levy_vs_fiat_tax';

const STRICT_CRYPTO = 'strict_crypto_regulation';
const DEBANK_CRYPTO = 'debank_crypto';
const CORP_PROGRESSIVE_TAX = 'corporate_highly_progressive_tax';

type LedgerMacro = Pick<MacroState, 'policyDecisions' | 'policyOutcomeLedger'>;

function outcome(macro: LedgerMacro, id: string): 'yes' | 'no' | undefined {
    return getResolvedPolicyOutcome(macro, id);
}

/**
 * Higher score favors a permanent dual-tender hybrid anchor (disciplined fiat + BTC check).
 * Score is combined with `(rng()-0.5)*1.2`; hybrid when sum >= 0.
 */
export function hybridAnchorScoreFromPolicyLedger(macro: LedgerMacro): number {
    let s = 0;

    const pub = outcome(macro, BTC_POLICY_PUBLIC_OBLIGATIONS_BTC);
    if (pub === 'no') s += 1.25;
    if (pub === 'yes') s -= 1.1;

    const sector = outcome(macro, BTC_POLICY_PUBLIC_SECTOR_HOLDINGS);
    if (sector === 'no') s += 1.05;
    if (sector === 'yes') s -= 0.95;

    const tax = outcome(macro, BTC_POLICY_SELF_CUSTODY_TAX_REGIME);
    if (tax === 'yes') s += 0.55;
    if (tax === 'no') s -= 0.2;

    const ubi = outcome(macro, BTC_POLICY_UBI_BTC_LEVY);
    if (ubi === 'no') s += 0.65;
    if (ubi === 'yes') s -= 0.45;

    const strict = outcome(macro, STRICT_CRYPTO);
    if (strict === 'yes') s += 0.4;
    if (strict === 'no') s -= 0.2;

    const debank = outcome(macro, DEBANK_CRYPTO);
    if (debank === 'yes') s -= 1.35;
    if (debank === 'no') s += 0.45;

    const corp = outcome(macro, CORP_PROGRESSIVE_TAX);
    if (corp === 'yes') s += 0.35;
    if (corp === 'no') s -= 0.15;

    const answeredFramework = [pub, sector, tax].filter(o => o === 'yes' || o === 'no').length;
    if (answeredFramework === 0) {
        s += 0.15;
    }

    return s;
}

export function resolveBtcGradualRegimeFromPolicyLedger(
    macro: MacroState,
    rng: () => number
): 'scheduled_full' | 'hybrid_permanent' {
    const score = hybridAnchorScoreFromPolicyLedger(macro);
    const noise = (rng() - 0.5) * 1.2;
    return score + noise >= 0 ? 'hybrid_permanent' : 'scheduled_full';
}

export interface CurrencyAmount {
    gold: number;
    silver: number;
}

export interface CurrencyDelta {
    goldAdd?: number;
    silverAdd?: number;
    gold?: number;
    silver?: number;
}

/** Apply relative then absolute currency changes; borrow 10 sp per gp when silver goes negative. */
export function applyCurrencyDelta(current: CurrencyAmount, delta: CurrencyDelta): CurrencyAmount {
    let gold = Math.max(0, current.gold);
    let silver = Math.max(0, current.silver ?? 0);

    if (delta.goldAdd !== undefined) gold += delta.goldAdd;
    if (delta.silverAdd !== undefined) silver += delta.silverAdd;

    while (silver < 0 && gold > 0) {
        gold -= 1;
        silver += 10;
    }
    if (silver < 0) silver = 0;

    if (delta.gold !== undefined) gold = Math.max(0, delta.gold);
    if (delta.silver !== undefined) silver = Math.max(0, delta.silver);

    while (silver >= 10) {
        gold += 1;
        silver -= 10;
    }

    return { gold, silver };
}

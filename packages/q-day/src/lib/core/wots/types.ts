export interface WotsSecret {
    bits: number;
    chainStarts: number[];
}

export interface WotsPublic {
    bits: number;
    chainEnds: number[];
}

export interface WotsSignature {
    bits: number;
    digits: number[];
    revealed: number[];
}

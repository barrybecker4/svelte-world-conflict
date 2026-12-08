export type SchemeId = 'schnorr' | 'slh-dsa' | 'shrincs' | 'ml-dsa' | 'falcon';

export interface LatticeDial {
    dimension: number;
    rejectionEnabled: boolean;
    gaussianEnabled: boolean;
}

export interface ToyDial {
    hashBits: number;
    treeHeight: number;
    layers: 1 | 2;
    ticketCount: number;
    lattice: LatticeDial;
    challengeBits: number;
}

export const DEFAULT_TOY_DIAL: ToyDial = {
    hashBits: 4,
    treeHeight: 3,
    layers: 1,
    ticketCount: 4,
    lattice: {
        dimension: 2,
        rejectionEnabled: true,
        gaussianEnabled: true
    },
    challengeBits: 1
};

export interface ToySizes {
    signatureUnits: number;
    publicKeyUnits: number;
}

export interface SignaturePart {
    label: string;
    value: string;
}

export interface KeyPair<PublicKey, SecretState> {
    publicKey: PublicKey;
    secret: SecretState;
}

export interface SignResult<Signature, SecretState> {
    signature: Signature;
    secret: SecretState;
}

export interface ToySignatureScheme<PublicKey, SecretState, Signature> {
    id: SchemeId;
    simplifiedNotes: string[];
    generateKeys(random: import('./random/seededRandom').SeededRandom, dial?: ToyDial): KeyPair<PublicKey, SecretState>;
    sign(
        secret: SecretState,
        message: string,
        random: import('./random/seededRandom').SeededRandom
    ): SignResult<Signature, SecretState>;
    verify(publicKey: PublicKey, message: string, signature: Signature): boolean;
    describeSignature(signature: Signature): SignaturePart[];
    measureSizes(signature: Signature, publicKey?: PublicKey): ToySizes;
}

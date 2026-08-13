export const IMPACT_DURATION_MS = 500;
export const SPARK_COUNT = 14;

export interface ImpactSpawn {
    x: number;
    y: number;
    color: string;
    thickness: number;
}

export interface ImpactParticle {
    angle: number;
    speed: number;
    size: number;
}

export interface ImpactEffect {
    x: number;
    y: number;
    color: string;
    thickness: number;
    startedAt: number;
    particles: ImpactParticle[];
}

export function impactStillAlive(ageMs: number): boolean {
    return ageMs < IMPACT_DURATION_MS;
}

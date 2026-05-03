import type { AiDifficulty, Company, PublicCompanyInfo } from '$lib/game/types';

type CompanyLike =
    | Pick<Company, 'aiCompanyPreset' | 'aiDifficulty'>
    | Pick<PublicCompanyInfo, 'aiCompanyPreset' | 'aiDifficulty'>;

export type AiDifficultyDisplay = AiDifficulty | 'custom';

export function getAiDifficultyDisplayValue(company: CompanyLike): AiDifficultyDisplay {
    if (company.aiCompanyPreset) return 'custom';
    return company.aiDifficulty ?? 'medium';
}

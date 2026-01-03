# Into the Singularity - Workforce & Technology

## 8. Workforce & AI Employees

### 8.1 Human Employees

```typescript
interface HumanWorkforce {
  count: number;
  averageSalary: number;
  morale: number;                        // 0-100
  productivity: number;                  // 0.5 - 2.0 multiplier
  attritionRate: number;
}

interface MoraleFactors {
  compensationVsMarket: number;          // -50 to +50
  meaningfulWork: number;                // 0-100 (are they being replaced by AI?)
  companyPerformance: number;            // 0-100
  workLifeBalance: number;               // 0-100
  jobSecurity: number;                   // 0-100 (fear of AI replacement)
}

function calculateMorale(factors: MoraleFactors): number {
  const weights = {
    compensationVsMarket: 0.30,
    meaningfulWork: 0.20,
    companyPerformance: 0.15,
    workLifeBalance: 0.15,
    jobSecurity: 0.20,
  };
  
  let morale = 50;
  morale += factors.compensationVsMarket * weights.compensationVsMarket;
  morale += (factors.meaningfulWork - 50) * weights.meaningfulWork;
  morale += (factors.companyPerformance - 50) * weights.companyPerformance;
  morale += (factors.workLifeBalance - 50) * weights.workLifeBalance;
  morale += (factors.jobSecurity - 50) * weights.jobSecurity;
  
  return Math.max(0, Math.min(100, morale));
}

function calculateAttrition(morale: number, unemploymentRate: number): number {
  let baseRate = 0.02;  // 2% monthly
  
  if (morale < 50) {
    baseRate += (50 - morale) * 0.001;
  }
  
  // High unemployment decreases attrition
  baseRate *= (1 - unemploymentRate);
  
  return Math.max(0.005, Math.min(0.10, baseRate));
}
```

### 8.2 AI Employee Tiers

```typescript
type AITier = 'assistant' | 'worker' | 'manager' | 'executive';

interface AIEmployeeCounts {
  assistants: number;
  workers: number;
  managers: number;
  executives: number;
}

interface AITierConfig {
  name: string;
  availableFrom: number;                 // Game year when available
  matureFrom: number;                    // Game year when fully reliable
  baseMonthlyCost: number;
  humanEquivalent: number;               // How many humans it replaces
  reliability: (year: number) => number; // 0-1
  capabilities: string[];
}

const AI_TIERS: Record<AITier, AITierConfig> = {
  assistant: {
    name: 'AI Assistant',
    availableFrom: 2024,
    matureFrom: 2027,
    baseMonthlyCost: 500,
    humanEquivalent: 0.5,                // Augments, doesn't replace
    reliability: (year) => Math.min(0.95, 0.80 + (year - 2024) * 0.05),
    capabilities: ['writing', 'research', 'basic_analysis', 'scheduling'],
  },
  worker: {
    name: 'AI Worker',
    availableFrom: 2027,
    matureFrom: 2032,
    baseMonthlyCost: 2000,
    humanEquivalent: 1.0,
    reliability: (year) => Math.min(0.98, 0.85 + (year - 2027) * 0.03),
    capabilities: ['customer_service', 'data_entry', 'coding', 'design', 'accounting'],
  },
  manager: {
    name: 'AI Manager',
    availableFrom: 2035,
    matureFrom: 2040,
    baseMonthlyCost: 8000,
    humanEquivalent: 3.0,
    reliability: (year) => Math.min(0.99, 0.90 + (year - 2035) * 0.02),
    capabilities: ['project_management', 'resource_allocation', 'performance_tracking'],
  },
  executive: {
    name: 'AI Executive',
    availableFrom: 2037,
    matureFrom: 2045,
    baseMonthlyCost: 30000,
    humanEquivalent: 10.0,
    reliability: (year) => Math.min(0.995, 0.85 + (year - 2037) * 0.02),
    capabilities: ['strategy', 'ma_analysis', 'market_positioning', 'crisis_management'],
  },
};

function getAIMonthlyCost(tier: AITier, gameYear: number): number {
  const config = AI_TIERS[tier];
  // Costs decrease 15% per year after availability
  const yearsAvailable = Math.max(0, gameYear - config.availableFrom);
  return config.baseMonthlyCost * Math.pow(0.85, yearsAvailable);
}
```

### 8.3 Workforce Productivity

```typescript
function calculateTotalProductivity(company: Company, gameYear: number): number {
  const humanBase = company.humanWorkforce.count * company.humanWorkforce.productivity;
  let aiProductivity = 0;
  
  for (const tier of ['assistant', 'worker', 'manager', 'executive'] as AITier[]) {
    const count = company.aiEmployees[`${tier}s`];
    const config = AI_TIERS[tier];
    const reliability = config.reliability(gameYear);
    const equivalent = config.humanEquivalent;
    
    if (tier === 'assistant') {
      // Assistants augment humans (multiplicative)
      aiProductivity += humanBase * (count * 0.5 * reliability);
    } else {
      // Others are direct replacements (additive)
      aiProductivity += count * equivalent * reliability;
    }
  }
  
  return humanBase + aiProductivity;
}
```

### 8.4 Global AI Population

```typescript
interface GlobalAIPopulation {
  total: number;
  byTier: Record<AITier, number>;
  gdpContribution: number;
  humanJobsDisplaced: number;
  computeDemand: number;
  energyDemand: number;
}

function calculateGlobalAIPopulation(gameYear: number): GlobalAIPopulation {
  const yearsSince2024 = gameYear - 2024;
  const growthFactor = Math.pow(10, yearsSince2024 / 5);  // 10x every 5 years
  
  return {
    total: Math.floor(1_000_000 * growthFactor),
    byTier: {
      assistant: Math.floor(800_000 * growthFactor),
      worker: Math.floor(150_000 * growthFactor * Math.max(0, yearsSince2024 - 3) / 10),
      manager: Math.floor(40_000 * growthFactor * Math.max(0, yearsSince2024 - 11) / 10),
      executive: Math.floor(10_000 * growthFactor * Math.max(0, yearsSince2024 - 13) / 10),
    },
    gdpContribution: 0,
    humanJobsDisplaced: 0,
    computeDemand: 0,
    energyDemand: 0,
  };
}
```

---

## 9. Tech Tree & Milestones

### 9.1 Tech Milestone Structure

```typescript
interface TechMilestone {
  id: string;
  name: string;
  category: TechCategory;
  description: string;
  prerequisites: string[];
  baseUnlockYear: number;
  variance: number;                      // +/- years of randomness
  globalProgress: number;                // 0-100
  effects: TechEffect[];
}

type TechCategory = 
  | 'ai' | 'robotics' | 'energy' | 'biotech' 
  | 'neurotech' | 'quantum' | 'space' | 'economic';

interface TechEffect {
  type: 'tam_multiply' | 'tam_collapse' | 'unlock_capability' | 'macro_change';
  target?: Industry | string;
  factor?: number;
  capability?: string;
  macroField?: string;
  macroValue?: number;
}
```

### 9.2 Tech Milestones Catalog

#### AI Progression
| ID | Name | Year | Prerequisites | Effects |
|----|------|------|---------------|---------|
| advanced_llms | Advanced LLMs | 2024 | - | Unlock AI assistants |
| ai_workers_viable | AI Workers Viable | 2027 | advanced_llms | Unlock AI workers, AI TAM 2x |
| multimodal_agents | Multimodal AI Agents | 2030 | ai_workers_viable | Robotics TAM 1.5x |
| proto_agi | Proto-AGI | 2033 | multimodal_agents | AI TAM 3x, productivity +10% |
| agi | AGI | 2037 | proto_agi | Unlock AI managers, AI TAM 5x |
| asi | ASI | 2042 | agi | Unlock AI executives, AI TAM 10x |
| singularity | The Singularity | 2048 | asi | **Game End Trigger** |

#### Robotics
| ID | Name | Year | Effects |
|----|------|------|---------|
| humanoid_prototype | Humanoid Prototypes | 2026 | - |
| humanoid_1_per_1000 | Robots 1:1000 | 2030 | Robotics TAM 3x |
| humanoid_1_per_100 | Robots 1:100 | 2035 | Robotics TAM 2x |
| humanoid_1_per_10 | Robots 1:10 | 2040 | Unemployment 40% |
| humanoid_1_per_1 | Robots 1:1 | 2043 | Unemployment 70% |
| humanoid_100_per_1 | Robots 100:1 | 2047 | Unemployment 95% |

#### Energy
| ID | Name | Year | Effects |
|----|------|------|---------|
| fusion_net_gain | Fusion Net Gain | 2028 | Energy TAM 1.5x |
| fusion_10_percent | Fusion 10% | 2032 | Energy costs 0.9x |
| fusion_40_percent | Fusion 40% | 2038 | Energy costs 0.5x |
| energy_free | Free Energy | 2044 | Energy TAM collapse, costs 0.01x |

#### Biotech
| ID | Name | Year | Effects |
|----|------|------|---------|
| gene_editing_diseases | Gene Editing Cures | 2027 | Biotech TAM 1.3x |
| cancer_cured | Cancer Cured | 2031 | Life expectancy 85 |
| all_disease_cured | All Disease Cured | 2035 | Life expectancy 95 |
| aging_halted | Aging Halted | 2039 | Biotech TAM 5x, life expectancy 150 |
| immortality | Immortality | 2045 | Biotech TAM 10x |

#### Neurotech
| ID | Name | Year | Effects |
|----|------|------|---------|
| consumer_bci | Consumer BCIs | 2028 | - |
| cognitive_enhancement | Cognitive Enhancement | 2033 | Human productivity 1.2x |
| memory_expansion | Memory Expansion | 2040 | Human productivity 1.5x |
| consciousness_upload | Consciousness Upload | 2045 | - |

#### Quantum
| ID | Name | Year | Effects |
|----|------|------|---------|
| quantum_1000_qubits | 1K Qubits | 2027 | Semiconductor TAM 1.2x |
| quantum_100k_qubits | 100K Qubits | 2032 | Semiconductor TAM 1.5x |
| quantum_supremacy | Quantum Supremacy | 2040 | - |
| quantum_billion | 1B Qubits | 2046 | - |

#### Space
| ID | Name | Year | Effects |
|----|------|------|---------|
| mars_landing | Mars Landing | 2028 | - |
| mars_colony | Mars Colony | 2035 | Defense TAM 1.5x |
| mars_terraforming | Terraforming | 2045 | - |
| interstellar | Interstellar Mission | 2055 | - |

#### Economic/Social
| ID | Name | Year | Effects |
|----|------|------|---------|
| unemployment_8 | 8% Unemployment | 2028 | - |
| unemployment_16 | 16% Unemployment | 2032 | - |
| unemployment_32 | 32% Unemployment | 2037 | - |
| ubi_trials | UBI Trials ($1K/mo) | 2028 | - |
| ubi_national | National UBI ($2K/mo) | 2032 | UBI $2000 |
| ubi_expanded | Expanded UBI ($10K/mo) | 2038 | UBI $10000 |
| post_scarcity | Post-Scarcity | 2045 | UBI $50000 |

### 9.3 Player R&D Investment

```typescript
interface CompanyTechState {
  cumulativeRDSpend: number;
  rdEfficiency: number;                  // 0.5 - 2.0
  milestoneProgress: Map<string, number>; // Per-milestone progress
  unlockedMilestones: string[];
  firstMoverBonuses: Map<string, number>;
  rdFocus: string | null;                // Current R&D target
}

function applyRDInvestment(
  company: Company,
  rdSpend: number,
  targetMilestone: string,
  macro: MacroState
): void {
  const milestone = TECH_MILESTONES.find(m => m.id === targetMilestone);
  if (!milestone) return;
  
  // Check prerequisites
  const prereqsMet = milestone.prerequisites.every(
    p => company.techState.unlockedMilestones.includes(p) || 
         macro.achievedMilestones.includes(p)
  );
  if (!prereqsMet) return;
  
  // Calculate progress: $10M = 1% progress
  const baseCost = 10_000_000;
  const progressIncrement = (rdSpend / baseCost) * company.techState.rdEfficiency;
  
  const currentProgress = company.techState.milestoneProgress.get(targetMilestone) || 0;
  const newProgress = Math.min(100, currentProgress + progressIncrement);
  company.techState.milestoneProgress.set(targetMilestone, newProgress);
  
  // First mover bonus if unlocked before global
  if (newProgress >= 100 && milestone.globalProgress < 100) {
    company.techState.unlockedMilestones.push(targetMilestone);
    company.techState.firstMoverBonuses.set(targetMilestone, 0.2);  // 20% advantage
  }
}
```

### 9.4 Global Tech Advancement

```typescript
function advanceGlobalTech(macro: MacroState, gameDate: Date): void {
  const gameYear = gameDate.getFullYear();
  
  for (const milestone of TECH_MILESTONES) {
    if (macro.achievedMilestones.includes(milestone.id)) continue;
    
    const prereqsMet = milestone.prerequisites.every(
      p => macro.achievedMilestones.includes(p)
    );
    if (!prereqsMet) continue;
    
    // Progress toward expected year
    const yearsUntilExpected = milestone.baseUnlockYear - gameYear;
    const targetProgress = Math.max(0, Math.min(100, 100 - (yearsUntilExpected * 20)));
    
    const randomAdjustment = (Math.random() - 0.5) * 5;
    const progressDelta = (targetProgress - milestone.globalProgress) * 0.01 + randomAdjustment;
    
    milestone.globalProgress = Math.max(0, Math.min(100, 
      milestone.globalProgress + progressDelta
    ));
    
    if (milestone.globalProgress >= 100) {
      macro.achievedMilestones.push(milestone.id);
      // Apply global effects
    }
  }
}
```

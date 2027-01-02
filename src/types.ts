export type StudioMode = 'demo' | 'learning';
export type PrimaryView = 'studio' | 'game' | 'resume' | 'catalog';

export type CodexTabKind = 'blueprint' | 'techniques' | 'math' | 'lab';

export interface GameChamberQuestion {
  id: string;
  chamberNumber: 1 | 2 | 3 | 4;
  chamberTitle: string;
  dimensionLabel: string;
  category: 'past_audit' | 'new_technique' | 'first_principles_math' | 'parameter_decision';
  recommendedCodexTab: CodexTabKind;
  contextSetup: string;
  questionLatex: string;
  clueLatex: string;
  optionsLatex: string[];
  correctIndex: number;
  optionDiagnostics: string[];
  proofEquationLatex: string;
  takeawayLatex: string;
}

export interface ProjectGameQuest {
  projectSlug: string;
  portalShortName: string;
  portalGlyph: string;
  realmSubtitle: string;
  architectSynthesis: string;
  chambers: [
    GameChamberQuestion,
    GameChamberQuestion,
    GameChamberQuestion,
    GameChamberQuestion,
  ];
}


export interface MetricComparison {
  metric: string;
  originalValue: string;
  revampedValue: string;
  deltaLabel: string;
}

export interface PastAuditFinding {
  fileRef: string;
  whatYouDid: string;
  strengthOrPitfall: 'strength' | 'pitfall';
  technicalDiagnosis: string;
}

export interface UpgradedTechnique {
  name: string;
  replaces: string;
  whyItImprovesGoal: string;
  mathematicalMechanism: string;
}

export interface FirstPrinciplesDerivation {
  id: string;
  title: string;
  intuitionQuestion: string;
  latexEquation: string;
  stepByStepExplanation: string;
  symbolLegend: { symbolLatex: string; meaning: string }[];
}

export interface ParameterDecisionRow {
  algorithm: string;
  parameterLatex: string;
  originalSetting: string;
  revampedSetting: string;
  mathematicalRole: string;
  biasVarianceTradeoff: string;
}

export interface MasteryCheckpointSpec {
  id: string;
  category: 'past_audit' | 'new_technique' | 'first_principles_math' | 'parameter_decision';
  prompt: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanationLatex: string;
}

export type LabKind =
  | 'imbalanced_banking'
  | 'buffon_monte_carlo'
  | 'neural_boundary_sentiment'
  | 'mnist_minkowski'
  | 'clinical_svd_rag'
  | 'cs235_phase1_supervised_svd'
  | 'cs235_phase2_spectral_isolation'
  | 'resume_vector_matcher'
  | 'nhanes_leakage_triage'
  | 'education_forgetting_ols';

export interface DSProjectStudio {
  slug: string;
  repoName: string;
  sourcePlatform?: 'github' | 'colab' | 'github_and_colab';
  colabUrl?: string;
  relatedRepos?: string[];
  repoUrl: string;
  notebookPath: string;
  domainTag: string;
  eraLabel: string;
  title: string;
  subtitle: string;
  goalStatement: string;
  executivePitch: string;
  resumeAlignment: string[];
  labKind: LabKind;
  metrics: MetricComparison[];
  pastAudit: PastAuditFinding[];
  upgradedTechniques: UpgradedTechnique[];
  derivations: FirstPrinciplesDerivation[];
  parameterDecisions: ParameterDecisionRow[];
  checkpoints: MasteryCheckpointSpec[];
  upgradedPythonSnippet: string;
}

export interface GitHubCatalogRepo {
  repoName: string;
  fullName: string;
  repoUrl: string;
  description: string;
  language: string;
  defaultBranch: string;
  stars: number;
  lastPushedAt: string;
  isDataScience: boolean;
}

export interface ResumeExperienceItem {
  role: string;
  organization: string;
  location: string;
  period: string;
  highlights: string[];
  linkedProjectSlugs: string[];
}

export interface ResumeEducationItem {
  degree: string;
  institution: string;
  period: string;
  focus: string;
  linkedProjectSlugs: string[];
}

export interface ConceptMasteryRecord {
  id: string;
  ownerId: string;
  projectSlug: string;
  checkpointId: string;
  category: 'past_audit' | 'new_technique' | 'first_principles_math' | 'parameter_decision';
  mastered: boolean;
  confidence: number;
  updatedAt: string;
}

export interface StudyNoteRecord {
  id: string;
  ownerId: string;
  projectSlug: string;
  title: string;
  noteType: 'math_intuition' | 'parameter_experiment' | 'demo_talking_point';
  content: string;
  parameterSnapshot: string;
  createdAt: string;
  updatedAt: string;
}

export interface HiddenProjectRecord {
  id: string;
  ownerId: string;
  targetKey: string;
  targetType: 'studio' | 'repo';
  hidden: boolean;
  updatedAt: string;
}

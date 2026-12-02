import { AuditConfig, CategoryId, EcosystemType, ScoringWeights } from './types';

export const SCORE_DISCLAIMER =
  'RepoReady heuristic score — not an official GitHub rating.';

export const DEFAULT_EXCLUDED_DIRECTORIES: readonly string[] = [
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  'coverage',
  'vendor',
  '.venv',
  'venv',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  '.gradle',
  'target',
  'bin',
  'obj',
  '.dart_tool',
  '.next',
  '.nuxt',
  '.cache',
  '.turbo',
];

export const COMMON_BUILD_OUTPUT_DIRECTORIES: readonly string[] = [
  'node_modules',
  'dist',
  'build',
  'out',
  'coverage',
  'target',
  'bin',
  'obj',
  '.gradle',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  '.venv',
  'venv',
  '.dart_tool',
  '.next',
  '.nuxt',
  '.turbo',
];

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  documentation: 25,
  communityGuidance: 25,
  contributorExperience: 20,
  maintenanceAutomation: 15,
  repositoryHygiene: 15,
};

export const DEFAULT_AUDIT_CONFIG: AuditConfig = {
  excludedDirectories: [...DEFAULT_EXCLUDED_DIRECTORIES],
  includeOptionalChecks: true,
  maxDirectoryEntries: 10000,
  maxDepth: 8,
  maxFileReadBytes: 262144,
  scoringWeights: { ...DEFAULT_SCORING_WEIGHTS },
};

export const CATEGORY_LABELS: Record<CategoryId, string> = {
  documentation: 'Documentation',
  communityGuidance: 'Community Guidance',
  contributorExperience: 'Contributor Experience',
  maintenanceAutomation: 'Maintenance Automation',
  repositoryHygiene: 'Repository Hygiene',
};

export const CATEGORY_ORDER: readonly CategoryId[] = [
  'documentation',
  'communityGuidance',
  'contributorExperience',
  'maintenanceAutomation',
  'repositoryHygiene',
];

export const ECOSYSTEM_LABELS: Record<EcosystemType, string> = {
  'node-ts': 'Node.js / TypeScript',
  python: 'Python',
  java: 'Java / Gradle / Maven',
  'kotlin-android': 'Kotlin / Android',
  cpp: 'C / C++',
  rust: 'Rust',
  go: 'Go',
  dotnet: '.NET',
  'flutter-dart': 'Flutter / Dart',
  generic: 'Generic',
};

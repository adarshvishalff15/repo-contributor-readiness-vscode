/**
 * Core domain models for the RepoReady repository readiness audit engine.
 * Kept strictly independent of the VS Code API so rules, scoring, templates,
 * and file generation can be unit-tested deterministically without launching VS Code.
 */

export type AuditStatus = 'PASS' | 'MISSING' | 'NEEDS REVIEW' | 'NOT APPLICABLE';

export type Severity = 'high' | 'medium' | 'low' | 'info';

export type CategoryId =
  | 'documentation'
  | 'communityGuidance'
  | 'contributorExperience'
  | 'maintenanceAutomation'
  | 'repositoryHygiene';

export type EcosystemType =
  | 'node-ts'
  | 'python'
  | 'java'
  | 'kotlin-android'
  | 'cpp'
  | 'rust'
  | 'go'
  | 'dotnet'
  | 'flutter-dart'
  | 'generic';

export type DetectionConfidence = 'high' | 'medium' | 'low';

export interface EcosystemDetection {
  ecosystem: EcosystemType;
  label: string;
  confidence: DetectionConfidence;
  evidence: string[];
}

export interface ProjectDetectionResult {
  primaryEcosystem: EcosystemType;
  primaryLabel: string;
  detectedEcosystems: EcosystemDetection[];
  hasCodeProject: boolean;
  hasConfigSurface: boolean;
  configEvidence: string[];
  hasTestSignals: boolean;
  testConfigEvidence: string[];
}

export interface DirectoryEntry {
  name: string;
  type: 'file' | 'directory' | 'symlink' | 'unknown';
}

export interface FileStat {
  type: 'file' | 'directory' | 'symlink' | 'unknown';
  size: number;
}

export interface TextFileContent {
  content: string;
  truncated: boolean;
  byteLength: number;
}

/**
 * Safe, read-and-create-only filesystem abstraction backed by `vscode.workspace.fs`
 * at runtime or in-memory / fixture adapters during tests.
 * Intentionally omits delete and command execution capabilities.
 */
export interface VirtualFileSystem {
  readDirectory(relativePath: string): Promise<DirectoryEntry[]>;
  readFileText(relativePath: string, maxBytes?: number): Promise<TextFileContent>;
  exists(relativePath: string): Promise<boolean>;
  stat(relativePath: string): Promise<FileStat | undefined>;
  writeFile(relativePath: string, content: string): Promise<void>;
}

export interface TextFileRecord {
  relativePath: string;
  content: string;
  truncated: boolean;
  byteLength: number;
}

export interface UnignoredCandidate {
  relativePath: string;
  directoryName: string;
}

export interface WorkspaceSnapshot {
  workspaceName: string;
  workspaceUri: string;
  files: string[];
  directories: string[];
  excludedEncountered: UnignoredCandidate[];
  textFiles: Map<string, TextFileRecord>;
  truncatedScan: boolean;
  inspectedEntries: number;
  readErrors: string[];
}

export type TemplateId =
  | 'readme'
  | 'contributing'
  | 'security'
  | 'support'
  | 'gitignore'
  | 'bug_report'
  | 'feature_request'
  | 'pr_template'
  | 'ci_workflow'
  | 'license';

export interface Finding {
  ruleId: string;
  title: string;
  category: CategoryId;
  severity: Severity;
  status: AuditStatus;
  evidence: string[];
  location: string;
  lineNumber?: number;
  explanation: string;
  suggestedFix: string;
  scaffoldAvailable: boolean;
  templateId?: TemplateId;
  pointsAwarded: number;
  maxPoints: number;
}

export interface CategoryScore {
  category: CategoryId;
  label: string;
  configuredWeight: number;
  normalizedWeight: number;
  pointsAwarded: number;
  maxPoints: number;
  percentage: number;
  weightedContribution: number;
  counts: Record<AuditStatus, number>;
}

export interface ScoringWeights {
  documentation: number;
  communityGuidance: number;
  contributorExperience: number;
  maintenanceAutomation: number;
  repositoryHygiene: number;
}

export interface AuditConfig {
  excludedDirectories: string[];
  includeOptionalChecks: boolean;
  maxDirectoryEntries: number;
  maxDepth: number;
  maxFileReadBytes: number;
  scoringWeights: ScoringWeights;
}

export interface AuditSummaryCounts {
  PASS: number;
  MISSING: number;
  'NEEDS REVIEW': number;
  'NOT APPLICABLE': number;
  total: number;
}

export interface AuditResult {
  workspaceName: string;
  workspaceUri: string;
  auditedAtIso: string;
  score: number;
  scoreLabel: string;
  scoreDisclaimer: string;
  projectDetection: ProjectDetectionResult;
  categories: CategoryScore[];
  findings: Finding[];
  counts: AuditSummaryCounts;
  snapshotStats: {
    filesScanned: number;
    directoriesScanned: number;
    truncatedScan: boolean;
    excludedEncountered: string[];
    readErrors: string[];
  };
}

export interface AuditContext {
  snapshot: WorkspaceSnapshot;
  detection: ProjectDetectionResult;
  config: AuditConfig;
  findFileExactOrCaseInsensitive(relativePath: string): TextFileRecord | undefined;
  findFilesMatching(predicate: (relativePath: string) => boolean): string[];
  getTextFile(relativePath: string): TextFileRecord | undefined;
}

export interface AuditRule {
  id: string;
  title: string;
  category: CategoryId;
  defaultSeverity: Severity;
  maxPoints: number;
  optional?: boolean;
  evaluate(ctx: AuditContext): Finding;
}

export type LicenseChoiceId = 'MIT' | 'Apache-2.0' | 'BSD-3-Clause';

export interface TemplateRenderOptions {
  workspaceName: string;
  ecosystem: EcosystemType;
  detectedEcosystems: EcosystemType[];
  licenseChoice?: LicenseChoiceId;
}

export interface TemplateDefinition {
  id: TemplateId;
  title: string;
  description: string;
  defaultRelativePath: string;
  requiresExplicitLicenseChoice?: boolean;
  requiresConfirmationNotice?: string;
  render(options: TemplateRenderOptions): {
    relativePath: string;
    content: string;
    notes: string[];
  };
}

export interface FilePreviewItem {
  templateId: TemplateId;
  relativePath: string;
  content: string;
  notes: string[];
  alreadyExists: boolean;
}

export interface FileGenerationOutcome {
  relativePath: string;
  templateId: TemplateId;
  status: 'created' | 'previewed' | 'skipped-existing' | 'cancelled' | 'error';
  message: string;
}

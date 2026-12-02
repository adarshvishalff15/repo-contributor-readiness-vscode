import { DEFAULT_AUDIT_CONFIG } from './constants';
import { WorkspaceDiscovery } from './discovery';
import { ProjectDetector } from './projectDetector';
import { ALL_AUDIT_RULES } from './rules';
import { ScoringEngine } from './scoring';
import {
  AuditConfig,
  AuditContext,
  AuditResult,
  AuditRule,
  TextFileRecord,
  VirtualFileSystem,
  WorkspaceSnapshot,
} from './types';
import { validateFindings } from './validation';

function buildAuditContext(
  snapshot: WorkspaceSnapshot,
  detection: ReturnType<ProjectDetector['detect']>,
  config: AuditConfig
): AuditContext {
  return {
    snapshot,
    detection,
    config,
    findFileExactOrCaseInsensitive(relativePath: string): TextFileRecord | undefined {
      const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').toLowerCase();
      return snapshot.textFiles.get(normalized);
    },
    findFilesMatching(predicate: (relativePath: string) => boolean): string[] {
      return snapshot.files.filter(predicate);
    },
    getTextFile(relativePath: string): TextFileRecord | undefined {
      const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').toLowerCase();
      return snapshot.textFiles.get(normalized);
    },
  };
}

export class AuditEngine {
  private readonly discovery = new WorkspaceDiscovery();
  private readonly detector = new ProjectDetector();
  private readonly scorer = new ScoringEngine();
  private readonly rules: readonly AuditRule[];

  constructor(rules: readonly AuditRule[] = ALL_AUDIT_RULES) {
    this.rules = rules;
  }

  async audit(
    fs: VirtualFileSystem,
    workspaceName: string,
    workspaceUri: string,
    partialConfig?: Partial<AuditConfig>,
    nowIso?: string
  ): Promise<AuditResult> {
    const config: AuditConfig = {
      ...DEFAULT_AUDIT_CONFIG,
      ...partialConfig,
      excludedDirectories:
        partialConfig?.excludedDirectories ?? DEFAULT_AUDIT_CONFIG.excludedDirectories,
      scoringWeights: {
        ...DEFAULT_AUDIT_CONFIG.scoringWeights,
        ...partialConfig?.scoringWeights,
      },
    };

    const snapshot = await this.discovery.discover(fs, workspaceName, workspaceUri, config);
    const detection = this.detector.detect(snapshot);
    const ctx = buildAuditContext(snapshot, detection, config);

    const findings = this.rules.map((rule) => rule.evaluate(ctx));
    validateFindings(findings);

    const scoreResult = this.scorer.compute(findings, config.scoringWeights);

    return {
      workspaceName,
      workspaceUri,
      auditedAtIso: nowIso ?? new Date().toISOString(),
      score: scoreResult.score,
      scoreLabel: scoreResult.scoreLabel,
      scoreDisclaimer: scoreResult.scoreDisclaimer,
      projectDetection: detection,
      categories: scoreResult.categories,
      findings,
      counts: scoreResult.counts,
      snapshotStats: {
        filesScanned: snapshot.files.length,
        directoriesScanned: snapshot.directories.length,
        truncatedScan: snapshot.truncatedScan,
        excludedEncountered: snapshot.excludedEncountered.map((e) => e.relativePath),
        readErrors: snapshot.readErrors,
      },
    };
  }
}

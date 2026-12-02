import * as vscode from 'vscode';
import { DEFAULT_AUDIT_CONFIG, DEFAULT_EXCLUDED_DIRECTORIES, DEFAULT_SCORING_WEIGHTS } from '../core/constants';
import { AuditConfig, ScoringWeights } from '../core/types';

export interface ExtensionSettings {
  auditConfig: Partial<AuditConfig>;
  autoRefreshOnFileChange: boolean;
}

export function readExtensionSettings(scope?: vscode.ConfigurationScope): ExtensionSettings {
  const cfg = vscode.workspace.getConfiguration('repoready', scope);

  const excludedDirectories = cfg.get<string[]>(
    'excludedDirectories',
    [...DEFAULT_EXCLUDED_DIRECTORIES]
  );
  const includeOptionalChecks = cfg.get<boolean>(
    'includeOptionalChecks',
    DEFAULT_AUDIT_CONFIG.includeOptionalChecks
  );
  const maxDirectoryEntries = cfg.get<number>(
    'maxDirectoryEntries',
    DEFAULT_AUDIT_CONFIG.maxDirectoryEntries
  );
  const scoringWeights = cfg.get<Partial<ScoringWeights>>(
    'scoringWeights',
    DEFAULT_SCORING_WEIGHTS
  );
  const autoRefreshOnFileChange = cfg.get<boolean>('autoRefreshOnFileChange', true);

  return {
    auditConfig: {
      excludedDirectories:
        Array.isArray(excludedDirectories) && excludedDirectories.length > 0
          ? excludedDirectories
          : [...DEFAULT_EXCLUDED_DIRECTORIES],
      includeOptionalChecks,
      maxDirectoryEntries:
        typeof maxDirectoryEntries === 'number' && maxDirectoryEntries >= 200
          ? maxDirectoryEntries
          : DEFAULT_AUDIT_CONFIG.maxDirectoryEntries,
      scoringWeights: {
        ...DEFAULT_SCORING_WEIGHTS,
        ...scoringWeights,
      },
    },
    autoRefreshOnFileChange,
  };
}

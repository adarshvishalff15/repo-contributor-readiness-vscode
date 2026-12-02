import * as vscode from 'vscode';
import { AuditResult, CategoryScore, Finding, Severity } from '../core/types';

export type GroupingMode = 'category' | 'severity';

const STATUS_RANK: Record<Finding['status'], number> = {
  MISSING: 0,
  'NEEDS REVIEW': 1,
  PASS: 2,
  'NOT APPLICABLE': 3,
};

const SEVERITY_RANK: Record<Severity, number> = {
  high: 0,
  medium: 1,
  low: 2,
  info: 3,
};

const SEVERITY_LABELS: Record<Severity, string> = {
  high: 'High Severity',
  medium: 'Medium Severity',
  low: 'Low Severity',
  info: 'Informational',
};

export type RepoReadyTreeNode =
  | { kind: 'emptyState'; label: string; description?: string }
  | { kind: 'workspaceRoot'; result: AuditResult }
  | { kind: 'infoNode'; label: string; description?: string; tooltip?: string; iconId: string; command?: vscode.Command }
  | { kind: 'categoryNode'; result: AuditResult; category: CategoryScore }
  | { kind: 'severityGroupNode'; result: AuditResult; severity: Severity; findings: Finding[] }
  | { kind: 'findingNode'; result: AuditResult; finding: Finding };

function sortFindings(findings: readonly Finding[]): Finding[] {
  return [...findings].sort((a, b) => {
    const sDiff = STATUS_RANK[a.status] - STATUS_RANK[b.status];
    if (sDiff !== 0) {
      return sDiff;
    }
    const sevDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (sevDiff !== 0) {
      return sevDiff;
    }
    return a.ruleId.localeCompare(b.ruleId);
  });
}

function getFindingIcon(finding: Finding): vscode.ThemeIcon {
  switch (finding.status) {
    case 'PASS':
      return new vscode.ThemeIcon('pass', new vscode.ThemeColor('testing.iconPassed'));
    case 'MISSING':
      return finding.severity === 'high'
        ? new vscode.ThemeIcon('error', new vscode.ThemeColor('testing.iconFailed'))
        : new vscode.ThemeIcon('warning', new vscode.ThemeColor('list.warningForeground'));
    case 'NEEDS REVIEW':
      return new vscode.ThemeIcon('warning', new vscode.ThemeColor('list.warningForeground'));
    case 'NOT APPLICABLE':
      return new vscode.ThemeIcon('circle-slash', new vscode.ThemeColor('disabledForeground'));
  }
}

function buildFindingTooltip(finding: Finding): vscode.MarkdownString {
  const md = new vscode.MarkdownString();
  md.isTrusted = false;
  md.appendMarkdown(`**${finding.ruleId}: ${finding.title}**\n\n`);
  md.appendMarkdown(`- **Status:** ${finding.status}\n`);
  md.appendMarkdown(`- **Severity:** ${finding.severity}\n`);
  md.appendMarkdown(
    `- **Location:** \`${finding.lineNumber ? `${finding.location}:${finding.lineNumber}` : finding.location}\`\n`
  );
  md.appendMarkdown(`- **Points:** ${finding.pointsAwarded} / ${finding.maxPoints}\n\n`);
  md.appendMarkdown(`**Why it matters:** ${finding.explanation}\n\n`);
  md.appendMarkdown(`**Evidence:**\n`);
  for (const ev of finding.evidence) {
    md.appendMarkdown(`- ${ev}\n`);
  }
  md.appendMarkdown(`\n**Suggested fix:** ${finding.suggestedFix}\n`);
  if (finding.scaffoldAvailable) {
    md.appendMarkdown(`\n*Starter template available for safe preview and creation.*`);
  }
  return md;
}

export class RepoReadyTreeDataProvider implements vscode.TreeDataProvider<RepoReadyTreeNode> {
  private readonly emitter = new vscode.EventEmitter<RepoReadyTreeNode | undefined | void>();
  readonly onDidChangeTreeData = this.emitter.event;

  private results: AuditResult[] = [];
  private groupingMode: GroupingMode = 'category';
  private scanning = false;

  setScanning(scanning: boolean): void {
    this.scanning = scanning;
    this.emitter.fire();
  }

  setResults(results: AuditResult[]): void {
    this.results = results;
    this.emitter.fire();
  }

  getResults(): readonly AuditResult[] {
    return this.results;
  }

  getGroupingMode(): GroupingMode {
    return this.groupingMode;
  }

  toggleGroupingMode(): GroupingMode {
    this.groupingMode = this.groupingMode === 'category' ? 'severity' : 'category';
    this.emitter.fire();
    return this.groupingMode;
  }

  getTreeItem(element: RepoReadyTreeNode): vscode.TreeItem {
    switch (element.kind) {
      case 'emptyState': {
        const item = new vscode.TreeItem(element.label, vscode.TreeItemCollapsibleState.None);
        item.description = element.description;
        item.iconPath = new vscode.ThemeIcon(this.scanning ? 'sync~spin' : 'checklist');
        item.command = {
          command: 'repoready.auditWorkspace',
          title: 'Audit Workspace',
        };
        return item;
      }

      case 'workspaceRoot': {
        const r = element.result;
        const item = new vscode.TreeItem(
          r.workspaceName,
          vscode.TreeItemCollapsibleState.Expanded
        );
        item.description = `${r.score}/100 · ${r.projectDetection.primaryLabel}`;
        item.iconPath = new vscode.ThemeIcon('folder-library');
        item.tooltip = `${r.scoreDisclaimer}\nScore: ${r.score}/100 (${r.scoreLabel})\nMissing: ${r.counts.MISSING}, Needs Review: ${r.counts['NEEDS REVIEW']}, Pass: ${r.counts.PASS}`;
        return item;
      }

      case 'infoNode': {
        const item = new vscode.TreeItem(element.label, vscode.TreeItemCollapsibleState.None);
        item.description = element.description;
        item.tooltip = element.tooltip;
        item.iconPath = new vscode.ThemeIcon(element.iconId);
        if (element.command) {
          item.command = element.command;
        }
        return item;
      }

      case 'categoryNode': {
        const c = element.category;
        const hasActionable = c.counts.MISSING > 0 || c.counts['NEEDS REVIEW'] > 0;
        const item = new vscode.TreeItem(
          c.label,
          hasActionable
            ? vscode.TreeItemCollapsibleState.Expanded
            : vscode.TreeItemCollapsibleState.Collapsed
        );
        item.description =
          c.maxPoints > 0
            ? `${c.percentage}% (${c.pointsAwarded}/${c.maxPoints} pts · wt ${c.normalizedWeight}%)`
            : `Optional (${c.counts.PASS} pass)`;
        item.iconPath = new vscode.ThemeIcon(
          hasActionable ? 'folder-active' : 'pass-filled'
        );
        item.tooltip = `${c.label}\nPass: ${c.counts.PASS} | Missing: ${c.counts.MISSING} | Needs Review: ${c.counts['NEEDS REVIEW']} | N/A: ${c.counts['NOT APPLICABLE']}`;
        return item;
      }

      case 'severityGroupNode': {
        const actionableCount = element.findings.filter(
          (f) => f.status === 'MISSING' || f.status === 'NEEDS REVIEW'
        ).length;
        const item = new vscode.TreeItem(
          SEVERITY_LABELS[element.severity],
          actionableCount > 0
            ? vscode.TreeItemCollapsibleState.Expanded
            : vscode.TreeItemCollapsibleState.Collapsed
        );
        item.description = `${element.findings.length} rule(s) · ${actionableCount} actionable`;
        item.iconPath = new vscode.ThemeIcon(
          element.severity === 'high'
            ? 'flame'
            : element.severity === 'medium'
              ? 'warning'
              : 'info'
        );
        return item;
      }

      case 'findingNode': {
        const f = element.finding;
        const item = new vscode.TreeItem(
          `${f.ruleId}: ${f.title}`,
          vscode.TreeItemCollapsibleState.None
        );
        const scaffoldTag =
          f.scaffoldAvailable && f.status === 'MISSING' ? ' · Template available' : '';
        item.description = `${f.status} · ${f.severity}${scaffoldTag}`;
        item.iconPath = getFindingIcon(f);
        item.tooltip = buildFindingTooltip(f);
        item.contextValue =
          f.scaffoldAvailable && f.status === 'MISSING'
            ? 'findingScaffoldable'
            : 'finding';
        item.command = {
          command: 'repoready.openFindingLocation',
          title: 'Open Finding Location',
          arguments: [element.result, f],
        };
        return item;
      }
    }
  }

  getChildren(element?: RepoReadyTreeNode): RepoReadyTreeNode[] {
    if (!element) {
      if (this.scanning && this.results.length === 0) {
        return [
          {
            kind: 'emptyState',
            label: 'Auditing workspace...',
            description: 'Inspecting repository structure locally',
          },
        ];
      }

      if (this.results.length === 0) {
        return [
          {
            kind: 'emptyState',
            label: 'Click to run RepoReady: Audit Workspace',
            description: 'Local-first contributor readiness scan',
          },
        ];
      }

      if (this.results.length === 1) {
        return this.buildSummaryAndGroups(this.results[0]!);
      }

      return this.results.map((result) => ({ kind: 'workspaceRoot', result }));
    }

    if (element.kind === 'workspaceRoot') {
      return this.buildSummaryAndGroups(element.result);
    }

    if (element.kind === 'categoryNode') {
      const catFindings = element.result.findings.filter(
        (f) => f.category === element.category.category
      );
      return sortFindings(catFindings).map((finding) => ({
        kind: 'findingNode',
        result: element.result,
        finding,
      }));
    }

    if (element.kind === 'severityGroupNode') {
      return sortFindings(element.findings).map((finding) => ({
        kind: 'findingNode',
        result: element.result,
        finding,
      }));
    }

    return [];
  }

  private buildSummaryAndGroups(result: AuditResult): RepoReadyTreeNode[] {
    const nodes: RepoReadyTreeNode[] = [
      {
        kind: 'infoNode',
        label: `Score: ${result.score} / 100 — ${result.scoreLabel}`,
        description: 'Open Report',
        tooltip: `${result.scoreDisclaimer}\nClick to open the full Markdown audit report with weight breakdown.`,
        iconId: 'dashboard',
        command: {
          command: 'repoready.openAuditReport',
          title: 'Open Audit Report',
        },
      },
      {
        kind: 'infoNode',
        label: result.scoreDisclaimer,
        tooltip:
          'This score is a local heuristic based on visible files and documentation structure. It is not an official GitHub rating and does not verify security or legal compliance.',
        iconId: 'shield',
      },
      {
        kind: 'infoNode',
        label: `Detected: ${result.projectDetection.detectedEcosystems
          .map((e) => `${e.label} (${e.confidence})`)
          .join(', ')}`,
        description: `${result.snapshotStats.filesScanned} files scanned`,
        tooltip: result.projectDetection.detectedEcosystems
          .map((e) => `${e.label}: ${e.evidence.join(', ')}`)
          .join('\n'),
        iconId: 'symbol-namespace',
      },
      {
        kind: 'infoNode',
        label: `Status: ${result.counts.PASS} Pass · ${result.counts.MISSING} Missing · ${result.counts['NEEDS REVIEW']} Review · ${result.counts['NOT APPLICABLE']} N/A`,
        description: `Grouped by ${this.groupingMode}`,
        tooltip: 'Use the toolbar toggle button to switch between Category and Severity grouping.',
        iconId: 'graph',
      },
    ];

    if (this.groupingMode === 'category') {
      for (const category of result.categories) {
        nodes.push({ kind: 'categoryNode', result, category });
      }
    } else {
      const severities: Severity[] = ['high', 'medium', 'low', 'info'];
      for (const sev of severities) {
        const list = result.findings.filter((f) => f.severity === sev);
        if (list.length > 0) {
          nodes.push({
            kind: 'severityGroupNode',
            result,
            severity: sev,
            findings: list,
          });
        }
      }
    }

    return nodes;
  }

  dispose(): void {
    this.emitter.dispose();
  }
}

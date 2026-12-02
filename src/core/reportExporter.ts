import { AuditResult, Finding } from './types';

function formatFindingRow(f: Finding): string {
  const loc = f.lineNumber ? `${f.location}:${f.lineNumber}` : f.location;
  const scaffold = f.scaffoldAvailable ? 'Yes' : 'No';
  return `| \`${f.ruleId}\` | ${f.status} | ${f.severity} | ${f.title} | \`${loc}\` | ${f.pointsAwarded}/${f.maxPoints} | ${scaffold} |`;
}

export class MarkdownReportExporter {
  export(results: readonly AuditResult[]): string {
    if (results.length === 0) {
      return '# RepoReady Audit Report\n\nNo workspace audit results available.\n';
    }

    const blocks = results.map((result) => this.exportSingle(result));
    return blocks.join('\n---\n\n');
  }

  exportSingle(result: AuditResult): string {
    const lines: string[] = [];

    lines.push(`# RepoReady Audit Report — ${result.workspaceName}`);
    lines.push('');
    lines.push(`> **${result.scoreDisclaimer}**`);
    lines.push('>');
    lines.push(
      '> Presence of documentation or policy files does not guarantee code security, legal compliance, or software quality.'
    );
    lines.push('');
    lines.push(`- **Heuristic Score:** ${result.score} / 100 (${result.scoreLabel})`);
    lines.push(`- **Audited At:** ${result.auditedAtIso}`);
    lines.push(
      `- **Detected Ecosystem(s):** ${result.projectDetection.detectedEcosystems
        .map((e) => `${e.label} (${e.confidence} confidence)`)
        .join('; ')}`
    );
    lines.push(
      `- **Summary Counts:** ${result.counts.PASS} PASS | ${result.counts.MISSING} MISSING | ${result.counts['NEEDS REVIEW']} NEEDS REVIEW | ${result.counts['NOT APPLICABLE']} NOT APPLICABLE`
    );
    lines.push(
      `- **Scan Scope:** ${result.snapshotStats.filesScanned} file(s), ${result.snapshotStats.directoriesScanned} director(ies)${result.snapshotStats.truncatedScan ? ' (scan truncated at maxDirectoryEntries limit)' : ''}`
    );
    lines.push('');

    lines.push('## Score Calculation Breakdown');
    lines.push('');
    lines.push(
      '| Category | Points | Score (%) | Configured Weight | Normalized Weight (%) | Weighted Contribution |'
    );
    lines.push('| --- | ---: | ---: | ---: | ---: | ---: |');
    for (const cat of result.categories) {
      lines.push(
        `| ${cat.label} | ${cat.pointsAwarded}/${cat.maxPoints} | ${cat.percentage}% | ${cat.configuredWeight} | ${cat.normalizedWeight}% | ${cat.weightedContribution} |`
      );
    }
    lines.push('');
    lines.push(
      `Formula: \`round(sum(categoryPercentage * (categoryWeight / activeWeightSum)))\` = **${result.score} / 100**. Categories with 0 applicable points are excluded from \`activeWeightSum\` so non-applicable checks do not penalize the repository.`
    );
    lines.push('');

    lines.push('## Findings Overview');
    lines.push('');
    lines.push('| Rule ID | Status | Severity | Check | Location | Points | Template |');
    lines.push('| --- | --- | --- | --- | --- | ---: | --- |');
    for (const finding of result.findings) {
      lines.push(formatFindingRow(finding));
    }
    lines.push('');

    const actionable = result.findings.filter(
      (f) => f.status === 'MISSING' || f.status === 'NEEDS REVIEW'
    );
    if (actionable.length > 0) {
      lines.push('## Actionable Details (Missing & Needs Review)');
      lines.push('');
      for (const f of actionable) {
        const loc = f.lineNumber ? `${f.location}:${f.lineNumber}` : f.location;
        lines.push(`### ${f.ruleId} — ${f.title} (${f.status}, severity: ${f.severity})`);
        lines.push('');
        lines.push(`- **Location:** \`${loc}\``);
        lines.push(`- **Evidence:** ${f.evidence.join(' | ')}`);
        lines.push(`- **Why it matters:** ${f.explanation}`);
        lines.push(`- **How to fix:** ${f.suggestedFix}`);
        lines.push(
          `- **Safe starter template:** ${f.scaffoldAvailable ? `Available (\`${f.templateId}\`)` : 'Manual edit recommended'}`
        );
        lines.push('');
      }
    }

    if (result.snapshotStats.readErrors.length > 0) {
      lines.push('## Read Warnings');
      lines.push('');
      for (const err of result.snapshotStats.readErrors) {
        lines.push(`- ${err}`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }
}

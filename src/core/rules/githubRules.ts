import { AuditContext, AuditRule, Finding, TextFileRecord } from '../types';
import { findMatchingFiles, getReadmeRecord, hasSubstantiveText } from './helpers';

function getIssueTemplateFiles(ctx: AuditContext): TextFileRecord[] {
  const paths = ctx.findFilesMatching((p) => {
    const lower = p.toLowerCase();
    return (
      lower.startsWith('.github/issue_template/') &&
      (lower.endsWith('.yml') || lower.endsWith('.yaml') || lower.endsWith('.md')) &&
      !lower.endsWith('/config.yml') &&
      !lower.endsWith('/config.yaml')
    );
  });
  return paths
    .map((p) => ctx.getTextFile(p))
    .filter((rec): rec is TextFileRecord => rec !== undefined);
}

export const PR_TEMPLATE_CANDIDATES = [
  '.github/pull_request_template.md',
  '.github/PULL_REQUEST_TEMPLATE.md',
  'PULL_REQUEST_TEMPLATE.md',
  'docs/pull_request_template.md',
  'docs/PULL_REQUEST_TEMPLATE.md',
] as const;

export const githubRules: AuditRule[] = [
  {
    id: 'GHB-001',
    title: '.github/ISSUE_TEMPLATE/ directory',
    category: 'contributorExperience',
    defaultSeverity: 'medium',
    maxPoints: 20,
    evaluate(ctx: AuditContext): Finding {
      const templates = getIssueTemplateFiles(ctx);
      const hasDir = ctx.snapshot.directories.some(
        (d) => d.toLowerCase() === '.github/issue_template'
      );

      if (templates.length > 0) {
        return {
          ruleId: 'GHB-001',
          title: '.github/ISSUE_TEMPLATE/ directory',
          category: 'contributorExperience',
          severity: 'medium',
          status: 'PASS',
          evidence: templates.map((t) => t.relativePath),
          location: '.github/ISSUE_TEMPLATE',
          explanation: 'Structured issue templates guide reporters to include reproducible details.',
          suggestedFix: 'Keep issue forms aligned with current versions and triage labels.',
          scaffoldAvailable: false,
          pointsAwarded: 20,
          maxPoints: 20,
        };
      }

      if (hasDir) {
        return {
          ruleId: 'GHB-001',
          title: '.github/ISSUE_TEMPLATE/ directory',
          category: 'contributorExperience',
          severity: 'medium',
          status: 'NEEDS REVIEW',
          evidence: ['Directory .github/ISSUE_TEMPLATE exists, but no .yml/.yaml/.md templates were found inside.'],
          location: '.github/ISSUE_TEMPLATE',
          explanation: 'An empty issue template folder provides no guidance to contributors.',
          suggestedFix: 'Add bug_report.yml and feature_request.yml inside .github/ISSUE_TEMPLATE/.',
          scaffoldAvailable: false,
          pointsAwarded: 5,
          maxPoints: 20,
        };
      }

      return {
        ruleId: 'GHB-001',
        title: '.github/ISSUE_TEMPLATE/ directory',
        category: 'contributorExperience',
        severity: 'medium',
        status: 'MISSING',
        evidence: ['No .github/ISSUE_TEMPLATE/ directory found.'],
        location: '.github/ISSUE_TEMPLATE',
        explanation:
          'Issue templates improve signal quality in bug reports and feature proposals before maintainers triage them.',
        suggestedFix:
          'Create .github/ISSUE_TEMPLATE/ containing bug report and feature request YAML forms.',
        scaffoldAvailable: false,
        pointsAwarded: 0,
        maxPoints: 20,
      };
    },
  },
  {
    id: 'GHB-002',
    title: '.github/ISSUE_TEMPLATE/config.yml',
    category: 'contributorExperience',
    defaultSeverity: 'low',
    maxPoints: 15,
    evaluate(ctx: AuditContext): Finding {
      const configs = findMatchingFiles(ctx, [
        '.github/ISSUE_TEMPLATE/config.yml',
        '.github/ISSUE_TEMPLATE/config.yaml',
      ]);

      if (configs.length === 0) {
        return {
          ruleId: 'GHB-002',
          title: '.github/ISSUE_TEMPLATE/config.yml',
          category: 'contributorExperience',
          severity: 'low',
          status: 'MISSING',
          evidence: ['Checked .github/ISSUE_TEMPLATE/config.yml and config.yaml — none found.'],
          location: '.github/ISSUE_TEMPLATE/config.yml',
          explanation:
            'Issue template config.yml controls blank issues and adds chooser links to support/security guidance.',
          suggestedFix:
            'Add .github/ISSUE_TEMPLATE/config.yml specifying blank_issues_enabled and optional contact links.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 15,
        };
      }

      const rec = configs[0]!;
      if (!hasSubstantiveText(rec.content, 12)) {
        return {
          ruleId: 'GHB-002',
          title: '.github/ISSUE_TEMPLATE/config.yml',
          category: 'contributorExperience',
          severity: 'low',
          status: 'NEEDS REVIEW',
          evidence: [`Found ${rec.relativePath}, but file appears nearly empty.`],
          location: rec.relativePath,
          lineNumber: 1,
          explanation: 'config.yml should define blank_issues_enabled or contact_links.',
          suggestedFix: `Populate ${rec.relativePath} with blank_issues_enabled and valid contact_links if applicable.`,
          scaffoldAvailable: false,
          pointsAwarded: 5,
          maxPoints: 15,
        };
      }

      return {
        ruleId: 'GHB-002',
        title: '.github/ISSUE_TEMPLATE/config.yml',
        category: 'contributorExperience',
        severity: 'low',
        status: 'PASS',
        evidence: [`Found ${rec.relativePath} (${rec.byteLength} bytes).`],
        location: rec.relativePath,
        lineNumber: 1,
        explanation: 'Issue chooser configuration file is present.',
        suggestedFix: 'Ensure any external contact_links point to maintained channels.',
        scaffoldAvailable: false,
        pointsAwarded: 15,
        maxPoints: 15,
      };
    },
  },
  {
    id: 'GHB-003',
    title: 'Pull request template',
    category: 'contributorExperience',
    defaultSeverity: 'medium',
    maxPoints: 25,
    evaluate(ctx: AuditContext): Finding {
      const rootAndSingle = findMatchingFiles(ctx, PR_TEMPLATE_CANDIDATES);
      const multiDirTemplates = ctx.findFilesMatching((p) =>
        p.toLowerCase().startsWith('.github/pull_request_template/') && p.toLowerCase().endsWith('.md')
      );
      const allMatches = [
        ...rootAndSingle.map((r) => r.relativePath),
        ...multiDirTemplates.filter((p) => !rootAndSingle.some((r) => r.relativePath === p)),
      ];

      if (allMatches.length === 0) {
        return {
          ruleId: 'GHB-003',
          title: 'Pull request template',
          category: 'contributorExperience',
          severity: 'medium',
          status: 'MISSING',
          evidence: [
            'Checked .github/pull_request_template.md, PULL_REQUEST_TEMPLATE.md, docs/pull_request_template.md, and .github/PULL_REQUEST_TEMPLATE/*.md — none found.',
          ],
          location: '.github/pull_request_template.md',
          explanation:
            'A pull request template reminds contributors to summarize motivation, test verification, and linked issues.',
          suggestedFix: 'Create .github/pull_request_template.md with summary and verification checklist items.',
          scaffoldAvailable: true,
          templateId: 'pr_template',
          pointsAwarded: 0,
          maxPoints: 25,
        };
      }

      const firstPath = allMatches[0]!;
      const rec = ctx.getTextFile(firstPath);
      if (rec && !hasSubstantiveText(rec.content, 25)) {
        return {
          ruleId: 'GHB-003',
          title: 'Pull request template',
          category: 'contributorExperience',
          severity: 'medium',
          status: 'NEEDS REVIEW',
          evidence: [`Found ${firstPath}, but content is minimal (${rec.byteLength} bytes).`],
          location: firstPath,
          lineNumber: 1,
          explanation: 'A near-empty pull request template offers little guidance to contributors.',
          suggestedFix: `Expand ${firstPath} with summary, testing verification, and breaking-change prompts.`,
          scaffoldAvailable: false,
          pointsAwarded: 12,
          maxPoints: 25,
        };
      }

      return {
        ruleId: 'GHB-003',
        title: 'Pull request template',
        category: 'contributorExperience',
        severity: 'medium',
        status: 'PASS',
        evidence: allMatches.map((m) => `Found ${m}`),
        location: firstPath,
        lineNumber: 1,
        explanation: 'Pull request template is present in a GitHub-supported location.',
        suggestedFix: 'Keep checklist items lightweight and relevant to contributor PRs.',
        scaffoldAvailable: false,
        pointsAwarded: 25,
        maxPoints: 25,
      };
    },
  },
  {
    id: 'GHB-004',
    title: 'Bug report template',
    category: 'contributorExperience',
    defaultSeverity: 'medium',
    maxPoints: 20,
    evaluate(ctx: AuditContext): Finding {
      const templates = getIssueTemplateFiles(ctx);
      const bugTemplate = templates.find(
        (t) =>
          /bug/i.test(t.relativePath) ||
          /name:\s*.*bug/i.test(t.content) ||
          /labels:\s*.*bug/i.test(t.content)
      );

      if (!bugTemplate) {
        return {
          ruleId: 'GHB-004',
          title: 'Bug report template',
          category: 'contributorExperience',
          severity: 'medium',
          status: 'MISSING',
          evidence: ['No bug report template found in .github/ISSUE_TEMPLATE/.'],
          location: '.github/ISSUE_TEMPLATE/bug_report.yml',
          explanation:
            'A structured bug report template prompts reporters for reproduction steps, expected vs actual behavior, and environment versions.',
          suggestedFix: 'Create .github/ISSUE_TEMPLATE/bug_report.yml using GitHub issue forms.',
          scaffoldAvailable: true,
          templateId: 'bug_report',
          pointsAwarded: 0,
          maxPoints: 20,
        };
      }

      if (!hasSubstantiveText(bugTemplate.content, 30)) {
        return {
          ruleId: 'GHB-004',
          title: 'Bug report template',
          category: 'contributorExperience',
          severity: 'medium',
          status: 'NEEDS REVIEW',
          evidence: [`Found ${bugTemplate.relativePath}, but content is minimal.`],
          location: bugTemplate.relativePath,
          lineNumber: 1,
          explanation: 'Bug template exists but lacks useful reproduction prompts.',
          suggestedFix: `Add reproduction steps, expected behavior, and environment fields to ${bugTemplate.relativePath}.`,
          scaffoldAvailable: false,
          pointsAwarded: 10,
          maxPoints: 20,
        };
      }

      return {
        ruleId: 'GHB-004',
        title: 'Bug report template',
        category: 'contributorExperience',
        severity: 'medium',
        status: 'PASS',
        evidence: [`Found ${bugTemplate.relativePath}.`],
        location: bugTemplate.relativePath,
        lineNumber: 1,
        explanation: 'Bug report template is configured.',
        suggestedFix: 'Verify form fields match your current runtime/environment matrix.',
        scaffoldAvailable: false,
        pointsAwarded: 20,
        maxPoints: 20,
      };
    },
  },
  {
    id: 'GHB-005',
    title: 'Feature request template',
    category: 'contributorExperience',
    defaultSeverity: 'medium',
    maxPoints: 20,
    evaluate(ctx: AuditContext): Finding {
      const templates = getIssueTemplateFiles(ctx);
      const featureTemplate = templates.find(
        (t) =>
          /(feature|enhancement|proposal|rfc)/i.test(t.relativePath) ||
          /name:\s*.*(feature|enhancement|proposal)/i.test(t.content)
      );

      if (!featureTemplate) {
        return {
          ruleId: 'GHB-005',
          title: 'Feature request template',
          category: 'contributorExperience',
          severity: 'medium',
          status: 'MISSING',
          evidence: ['No feature request template found in .github/ISSUE_TEMPLATE/.'],
          location: '.github/ISSUE_TEMPLATE/feature_request.yml',
          explanation:
            'A feature request template asks proposers to explain the problem, proposed solution, and alternatives considered.',
          suggestedFix: 'Create .github/ISSUE_TEMPLATE/feature_request.yml.',
          scaffoldAvailable: true,
          templateId: 'feature_request',
          pointsAwarded: 0,
          maxPoints: 20,
        };
      }

      if (!hasSubstantiveText(featureTemplate.content, 30)) {
        return {
          ruleId: 'GHB-005',
          title: 'Feature request template',
          category: 'contributorExperience',
          severity: 'medium',
          status: 'NEEDS REVIEW',
          evidence: [`Found ${featureTemplate.relativePath}, but content is minimal.`],
          location: featureTemplate.relativePath,
          lineNumber: 1,
          explanation: 'Feature template exists but lacks clear problem/motivation fields.',
          suggestedFix: `Add problem statement and alternatives fields to ${featureTemplate.relativePath}.`,
          scaffoldAvailable: false,
          pointsAwarded: 10,
          maxPoints: 20,
        };
      }

      return {
        ruleId: 'GHB-005',
        title: 'Feature request template',
        category: 'contributorExperience',
        severity: 'medium',
        status: 'PASS',
        evidence: [`Found ${featureTemplate.relativePath}.`],
        location: featureTemplate.relativePath,
        lineNumber: 1,
        explanation: 'Feature request template is configured.',
        suggestedFix: 'Keep questions focused on user problem and scope.',
        scaffoldAvailable: false,
        pointsAwarded: 20,
        maxPoints: 20,
      };
    },
  },
  {
    id: 'GHB-006',
    title: '.github/FUNDING.yml (optional)',
    category: 'contributorExperience',
    defaultSeverity: 'info',
    maxPoints: 0,
    optional: true,
    evaluate(ctx: AuditContext): Finding {
      const funding = ctx.findFileExactOrCaseInsensitive('.github/FUNDING.yml');
      if (funding) {
        return {
          ruleId: 'GHB-006',
          title: '.github/FUNDING.yml (optional)',
          category: 'contributorExperience',
          severity: 'info',
          status: 'PASS',
          evidence: [`Found ${funding.relativePath} (${funding.byteLength} bytes).`],
          location: funding.relativePath,
          lineNumber: 1,
          explanation: 'Optional sponsorship configuration is present.',
          suggestedFix: 'Confirm listed sponsorship handles belong to active project maintainers.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 0,
        };
      }

      return {
        ruleId: 'GHB-006',
        title: '.github/FUNDING.yml (optional)',
        category: 'contributorExperience',
        severity: 'info',
        status: 'NOT APPLICABLE',
        evidence: ['Optional check: .github/FUNDING.yml is not present.'],
        location: '.github/FUNDING.yml',
        explanation: 'FUNDING.yml is entirely optional and only applies if maintainers choose to accept sponsorships.',
        suggestedFix: 'Optionally create .github/FUNDING.yml if the project accepts community sponsorships.',
        scaffoldAvailable: false,
        pointsAwarded: 0,
        maxPoints: 0,
      };
    },
  },
  {
    id: 'GHB-007',
    title: 'Discussions / support guidance (optional)',
    category: 'contributorExperience',
    defaultSeverity: 'info',
    maxPoints: 0,
    optional: true,
    evaluate(ctx: AuditContext): Finding {
      if (!ctx.config.includeOptionalChecks) {
        return {
          ruleId: 'GHB-007',
          title: 'Discussions / support guidance (optional)',
          category: 'contributorExperience',
          severity: 'info',
          status: 'NOT APPLICABLE',
          evidence: ['Optional checks disabled via repoready.includeOptionalChecks.'],
          location: '.github/ISSUE_TEMPLATE/config.yml',
          explanation: 'Optional community discussions check skipped by configuration.',
          suggestedFix: 'Enable repoready.includeOptionalChecks to evaluate optional items.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 0,
        };
      }

      const candidateFiles = [
        ctx.findFileExactOrCaseInsensitive('.github/ISSUE_TEMPLATE/config.yml'),
        ctx.findFileExactOrCaseInsensitive('.github/ISSUE_TEMPLATE/config.yaml'),
        ctx.findFileExactOrCaseInsensitive('SUPPORT.md'),
        ctx.findFileExactOrCaseInsensitive('.github/SUPPORT.md'),
        getReadmeRecord(ctx),
      ].filter((r): r is TextFileRecord => r !== undefined);

      const matched = candidateFiles.filter((r) => /\bdiscussions?\b/i.test(r.content));
      if (matched.length > 0) {
        return {
          ruleId: 'GHB-007',
          title: 'Discussions / support guidance (optional)',
          category: 'contributorExperience',
          severity: 'info',
          status: 'PASS',
          evidence: matched.map((m) => `References Discussions in ${m.relativePath}`),
          location: matched[0]!.relativePath,
          lineNumber: 1,
          explanation: 'Repository documentation directs questions to community Discussions.',
          suggestedFix: 'Verify GitHub Discussions is enabled if linked.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 0,
        };
      }

      return {
        ruleId: 'GHB-007',
        title: 'Discussions / support guidance (optional)',
        category: 'contributorExperience',
        severity: 'info',
        status: 'NOT APPLICABLE',
        evidence: ['Optional check: no Discussions guidance referenced in README, SUPPORT.md, or issue config.'],
        location: '.github/ISSUE_TEMPLATE/config.yml',
        explanation: 'Optional guidance for projects using GitHub Discussions or dedicated Q&A channels.',
        suggestedFix: 'If GitHub Discussions is enabled, reference it in SUPPORT.md and .github/ISSUE_TEMPLATE/config.yml.',
        scaffoldAvailable: false,
        pointsAwarded: 0,
        maxPoints: 0,
      };
    },
  },
];
